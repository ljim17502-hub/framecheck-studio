"""Verify local server boundaries and optionally a supplied Chinese OCR test PNG."""
import http.client
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]

class EndpointTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.child = subprocess.Popen([sys.executable, str(ROOT/'serve.py'), '--port','8769'],
                                     stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                     text=True)
        cls.origin = 'http://127.0.0.1:8769'
        if '8769' not in cls.child.stdout.readline():
            raise RuntimeError('本地测试服务未启动。')

    @classmethod
    def tearDownClass(cls):
        cls.child.terminate()
        cls.child.wait(timeout=3)
        cls.child.stdout.close()

    def request(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection('127.0.0.1',8769,timeout=20)
        try:
            conn.request(method,path,body=body,headers=headers or {})
            res = conn.getresponse()
            return res.status, dict(res.getheaders()), res.read()
        finally:
            conn.close()

    def test_static_allowlist_and_adversarial_host_rejected(self):
        self.assertEqual(self.request('GET','/')[0],200)
        self.assertEqual(self.request('HEAD','/')[0],200)
        status, headers, body = self.request('GET','/icons.svg')
        self.assertEqual(status,200)
        self.assertTrue(next(v for k,v in headers.items() if k.lower()=='content-type').startswith('image/svg+xml'))
        self.assertIn(b'<symbol',body)
        self.assertEqual(self.request('GET','/serve.py')[0],404)
        self.assertEqual(self.request('HEAD','/serve.py')[0],404)
        self.assertEqual(self.request('GET','/api/status',headers={'Host':'example.test'})[0],403)
        self.assertEqual(self.request('POST','/api/ocr',headers={'Origin':'https://example.test'})[0],403)

    def test_video_range(self):
        status, headers, data = self.request('GET','/demo/original.mp4',headers={'Range':'bytes=0-255'})
        self.assertEqual(status,206)
        self.assertTrue(headers['Content-Range'].startswith('bytes 0-255/'))
        with (ROOT/'demo/original.mp4').open('rb') as file:
            self.assertEqual(data,file.read(256))

    @unittest.skipUnless(os.environ.get('FRAMECHECK_OCR_PNG'),'optional OCR image not set')
    def test_chinese_ocr(self):
        body=Path(os.environ['FRAMECHECK_OCR_PNG']).read_bytes()
        status, _, result=self.request('POST','/api/ocr',body,{'Origin':self.origin,'Content-Type':'image/png','X-OCR-Language':'chi_sim'})
        self.assertEqual(status,200)
        self.assertIn('班列车'.encode(),result)

if __name__=='__main__':
    unittest.main()
