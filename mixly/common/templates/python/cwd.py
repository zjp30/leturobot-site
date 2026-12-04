try:
    import os
except ImportError:
    import uos as os

print('\x1e' + os.getcwd() + '\x1e', end='')