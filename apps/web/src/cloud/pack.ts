// Saves are compressed for the cloud: a long-running homestead's log would otherwise
// outgrow a Firestore record after some fifty game years.
const through = (body: BodyInit, step: TransformStream) =>
  new Response(new Response(body).body!.pipeThrough(step));

export async function pack(text: string): Promise<string> {
  const packed = await through(text, new CompressionStream('gzip')).arrayBuffer();
  let binary = '';
  for (const byte of new Uint8Array(packed)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function unpack(data: string): Promise<string> {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return through(bytes, new DecompressionStream('gzip')).text();
}
