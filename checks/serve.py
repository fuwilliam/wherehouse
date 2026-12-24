import sys, functools, http.server as h
class S(h.ThreadingHTTPServer): request_queue_size = 256
class Q(h.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
S(('127.0.0.1', int(sys.argv[1])), functools.partial(Q, directory=sys.argv[2])).serve_forever()
