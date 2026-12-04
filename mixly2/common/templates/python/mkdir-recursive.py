try:
    import os
except ImportError:
    import uos as os

def mkdirs(path):
    is_abs = path.startswith('/')
    parts = [p for p in path.split('/') if p]
    current = '/' if is_abs else ''
    for part in parts:
        if current in ('', '/'):
            current = current + part
        else:
            current = current + '/' + part
        try:
            os.mkdir(current)
        except OSError:
            pass

mkdirs('{{&path}}')