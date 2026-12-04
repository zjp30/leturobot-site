import sys
import urllib.parse


def input(prompt=''):
    try:
        prompt = '' if prompt is None else str(prompt)
    except Exception:
        prompt = ''

    sys.stdout.write('>>>' + prompt)
    sys.stdout.flush()

    line = sys.stdin.readline()
    if line == '':
        raise EOFError

    line = line.rstrip('\n')
    line = line.rstrip('\r')
    return urllib.parse.unquote(line)
