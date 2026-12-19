const GZIP = 'gzip:';

export async function encodeBridgeText(text: string) {
  if (text.length < 512 * 1024) return text;
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  // 24 KiB is divisible by three, so only the last block needs padding.
  const blocks: string[] = [];
  for (let i = 0; i < bytes.length; i += 24576) {
    blocks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  }
  return GZIP + blocks.join('');
}

export async function decodeBridgeText(text: string) {
  if (!text.startsWith(GZIP)) return text;
  const binary = atob(text.slice(GZIP.length));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new TextDecoder('utf-8',{fatal:true}).decode(await new Response(stream).arrayBuffer());
}
