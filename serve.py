"""Same-machine OCR endpoint; no non-loopback deployment support."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
import argparse, functools, json, re, shutil, subprocess
from threading import BoundedSemaphore

PORT = 8765
MAX_INPUT = 2_000_000
OCR_SLOTS = BoundedSemaphore(2)

class Handler(SimpleHTTPRequestHandler):
    def reply(self, status, payload):
        data = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)

    def valid_host(self):
        return self.headers.get('Host') in (f'127.0.0.1:{PORT}', f'localhost:{PORT}')

    static_paths = frozenset(('/', '/index.html','/styles.css','/icons.svg','/app.mjs','/compare.mjs','/media.mjs','/ocr.mjs','/demo/original.mp4','/demo/enhanced.mp4','/demo/original.srt','/demo/enhanced.srt','/demo/poster.jpg'))

    def do_HEAD(self):
        if not self.valid_host() or urlparse(self.path).path not in self.static_paths:
            self.send_error(404)
        else:
            super().do_HEAD()

    def send_video(self, path):
        file = Path(__file__).parent / path.lstrip('/')
        try:
            total = file.stat().st_size
        except OSError:
            return self.send_error(404)
        range_header = self.headers.get('Range')
        if not range_header:
            return super().do_GET()
        match = re.fullmatch(r'bytes=([0-9]{0,20})-([0-9]{0,20})', range_header)
        if match and match[1]:
            lo, hi = int(match[1]), min(total-1, int(match[2]) if match[2] else total-1)
        elif match and match[2]:
            lo, hi = max(0, total-int(match[2])), total-1
        else:
            lo, hi = 1, 0
        if lo > hi:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{total}')
            self.end_headers()
            return
        self.send_response(206)
        self.send_header('Content-Type', 'video/mp4')
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Content-Range', f'bytes {lo}-{hi}/{total}')
        self.send_header('Content-Length', str(hi-lo+1))
        self.end_headers()
        with file.open('rb') as reader:
            reader.seek(lo)
            remaining = hi-lo+1
            while remaining:
                chunk = reader.read(min(65536, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    break
                remaining -= len(chunk)

    def do_GET(self):
        if not self.valid_host():
            self.reply(403, {'error':'仅允许同机访问。'})
        elif self.path == '/api/status':
            langs = []
            if shutil.which('tesseract'):
                try:
                    langs = subprocess.check_output(['tesseract', '--list-langs'], stderr=subprocess.DEVNULL, timeout=3, text=True).splitlines()[1:]
                except (subprocess.SubprocessError, OSError):
                    pass
            self.reply(200, {'languages': langs})
        # Never serve Git history, server source or hidden paths.
        elif urlparse(self.path).path in self.static_paths:
            path = urlparse(self.path).path
            if path.endswith('.mp4'):
                self.send_video(path)
            else:
                super().do_GET()
        else:
            self.reply(404, {'error':'没有这个资源。'})

    def do_POST(self):
        if self.path != '/api/ocr':
            return self.reply(404, {'error':'没有这个接口。'})
        if not self.valid_host() or self.headers.get('Origin') != 'http://' + self.headers.get('Host',''):
            return self.reply(403, {'error':'仅允许同源访问。'})
        if not shutil.which('tesseract'):
            return self.reply(503, {'error':'未安装 Tesseract OCR；也可导入 SRT。'})
        lang = self.headers.get('X-OCR-Language', '')
        if lang not in ('chi_sim','eng','chi_sim+eng') or self.headers.get('Content-Type') != 'image/png':
            return self.reply(415, {'error':'图像或识别语言不受支持。'})
        try:
            size = int(self.headers.get('Content-Length','0'))
        except ValueError:
            size = 0
        if not 24 < size <= MAX_INPUT:
            return self.reply(413, {'error':'截图超出大小限制。'})
        if self.headers.get('Transfer-Encoding'):
            return self.reply(400, {'error':'不支持分块请求。'})
        self.connection.settimeout(8)
        try:
            png = self.rfile.read(size)
        except TimeoutError:
            return self.reply(408, {'error':'读取截图超时。'})
        if png[:8] != bytes.fromhex('89504e470d0a1a0a') or png[12:16] != b'IHDR' or any(not 1 <= int.from_bytes(png[i:i+4], 'big') <= 4096 for i in (16,20)):
            return self.reply(415, {'error':'截图格式或尺寸不受支持。'})
        if not OCR_SLOTS.acquire(blocking=False):
            return self.reply(429, {'error':'识别繁忙，请重试。'})
        try:
            proc = subprocess.run(['tesseract','stdin','stdout','-l',lang,'--psm','6'],input=png,capture_output=True,timeout=15,check=True)
            return self.reply(200, {'text': proc.stdout.decode('utf-8',errors='replace').strip()})
        except (subprocess.SubprocessError,OSError):
            return self.reply(422, {'error':'识别失败，请确认对应语言模型已安装，或导入 SRT。'})
        finally:
            OCR_SLOTS.release()

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=PORT)
    PORT=parser.parse_args().port
    server=ThreadingHTTPServer(('127.0.0.1',PORT),functools.partial(Handler,directory=str(Path(__file__).parent)))
    print(f'字幕质检工作台：http://127.0.0.1:{PORT}',flush=True)
    server.serve_forever()
