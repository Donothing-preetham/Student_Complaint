#!/usr/bin/env python3
"""Local dev server that never lets the browser keep a stale app version."""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
print("ProofPoint running at http://localhost:%d" % port)
ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
