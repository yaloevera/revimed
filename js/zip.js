/* Lecteur ZIP minimal (un .pptx est un zip de XML). Sans dépendance : décompression par
   DecompressionStream("deflate-raw"), natif dans Chrome/Edge 80+, Firefox 113+, Safari 16.4+.
   ZIP.open(arrayBuffer) → { names[], has(nom), text(nom), bytes(nom) } */
const ZIP = (() => {
  "use strict";
  const td = new TextDecoder("utf-8");
  async function inflate(u8) {
    if (typeof DecompressionStream !== "function") throw new Error("Navigateur trop ancien pour lire les .pptx (DecompressionStream absent). Mets-le à jour ou exporte le cours en PDF.");
    const ds = new DecompressionStream("deflate-raw");
    const out = new Response(new Blob([u8]).stream().pipeThrough(ds));
    return new Uint8Array(await out.arrayBuffer());
  }
  function open(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    // fin du répertoire central (EOCD), cherchée depuis la fin (commentaire ≤ 64 Ko)
    let e = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("Fichier ZIP illisible (pas un .pptx valide ?)");
    const count = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    const entries = new Map();
    for (let k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Répertoire ZIP corrompu");
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), size = dv.getUint32(p + 24, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nlen));
      entries.set(name, { method, csize, size, off });
      p += 46 + nlen + xlen + clen;
    }
    async function bytes(name) {
      const en = entries.get(name); if (!en) return null;
      const o = en.off; if (dv.getUint32(o, true) !== 0x04034b50) throw new Error("Entrée ZIP corrompue : " + name);
      const start = o + 30 + dv.getUint16(o + 26, true) + dv.getUint16(o + 28, true), data = u8.subarray(start, start + en.csize);
      if (en.method === 0) return data.slice();
      if (en.method === 8) return inflate(data);
      throw new Error("Compression non gérée (" + en.method + ") : " + name);
    }
    return { names: [...entries.keys()], has: (n) => entries.has(n), bytes, text: async (n) => { const b = await bytes(n); return b ? td.decode(b) : null; } };
  }
  return { open };
})();
