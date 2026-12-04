"""
Sant Audio

Micropython library for the MixGo SANT Audio (CI1302)
=======================================================
@dahanzimin From the Mixly Team
"""
import time
from audio import Audio as _Audio

class _R:
    sample_rate = 16000
    def __setattr__(self, n, v):
        pass

class Audio(_Audio):
    def __init__(self, asr, rx_size=2048, tx_size=2048):
        super().__init__(16000, rx_size, tx_size)
        self.asr = asr
        self.mic = self.spk = _R()
        self._rec = self._play = False
        self._yield = False

    def mic_read_bytes(self, size=2048):
        '''User use'''
        _buf = self.buffer if size == len(self.buffer) else bytearray(size)
        self.mic_read(_buf)
        return _buf

    def spk_write_bytes(self, _buf):
        '''User use'''
        self.spk_write(_buf)
        self.spk_stop()

    def mic_read(self, buf=None):
        """Inheritance use"""
        if self._play:
            self.spk_stop()
        if not self._rec:
            self.asr.record_start()
            self._rec = True
        mv = memoryview(self.buffer if buf is None else buf)
        n, t0 = 0, time.ticks_ms()
        while n < len(mv):
            got = self.asr.record_read(mv[n:])
            if got:
                n, t0 = n + got, time.ticks_ms()
            elif time.ticks_diff(time.ticks_ms(), t0) > 2000:
                break
            else:
                time.sleep_ms(10)

    def mic_stop(self):
        """Inheritance use"""
        if self._rec:
            self.asr.record_stop()
            self._rec = False

    def spk_write(self, _buf):
        """Inheritance use. 被唤醒/命令词打断时返回 False，上层结束整段播放。"""
        if self._rec:
            self.mic_stop()
        if self._yield:
            return False
        if not self._play:
            self.asr.play_start()
            self._play = True
        if _buf:
            try:
                self.asr.play_write(_buf)
            except OSError:
                try:
                    self.asr.play_stop()
                except OSError:
                    pass
                self._play = False
                self._yield = True
                return False

    def spk_stop(self):
        """Inheritance use"""
        self._yield = False
        if self._play:
            self.asr.play_end()
            self.asr.wait_idle()
            self._play = False
