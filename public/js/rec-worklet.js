/* Listens to both sides of a call while it is being recorded (public/js/calls.js): input 0 is this person's microphone, input 1 is the
   sound of the call. It hands back the two mixed together, a tenth of a second at a time, and how loud each side was. */
class CallEar extends AudioWorkletProcessor {
  constructor() { super(); this.size = Math.round(sampleRate / 10); this.fresh(); }
  fresh() { this.buf = new Float32Array(this.size); this.at = 0; this.a = 0; this.b = 0; }
  process(inputs) {
    const mono = l => { if (!l || !l.length) return null; if (l.length === 1) return l[0]; const o = new Float32Array(l[0].length); for (const c of l) for (let i = 0; i < o.length; i++) o[i] += c[i] / l.length; return o; };
    const x = mono(inputs[0]), y = mono(inputs[1]), n = (x || y || { length: 128 }).length;
    for (let i = 0; i < n; i++) { const p = x ? x[i] : 0, q = y ? y[i] : 0; this.a += p * p; this.b += q * q; this.buf[this.at++] = Math.max(-1, Math.min(1, p + q)); if (this.at === this.size) { this.port.postMessage({ pcm: this.buf, a: Math.sqrt(this.a / this.size), b: Math.sqrt(this.b / this.size) }, [this.buf.buffer]); this.fresh(); } }
    return true;
  }
}
registerProcessor('call-ear', CallEar);
