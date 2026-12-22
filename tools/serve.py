# Local web server for Retro Basketball that never lets the browser keep stale
# copies of the game files, so a refresh always loads the newest version.
#   python tools/serve.py [port]
import functools
import http.server
import os
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache, no-store, must-revalidate')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    handler = functools.partial(NoCacheHandler, directory=root)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    print('Retro Basketball on http://localhost:%d' % port, flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
