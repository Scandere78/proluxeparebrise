import "server-only";
import { lookup } from "node:dns";
import type { IncomingMessage } from "node:http";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

/** Message destiné à l'atelier, à la différence d'une panne imprévue. */
export class SupplierError extends Error {}
/** Le site répond, mais ne veut pas de lecture automatique. */
export class RefusedError extends SupplierError {}

const blocked = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(address, prefix, "ipv4");

/** IPv6 : seules les adresses publiques (2000::/3) passent, hors tunnels qui cachent une IPv4. */
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
const tunnels = new BlockList();
tunnels.addSubnet("2002::", 16, "ipv6");
tunnels.addSubnet("2001::", 23, "ipv6");
tunnels.addSubnet("2001:db8::", 32, "ipv6");

export function isPublicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) return publicV6.check(address, "ipv6") && !tunnels.check(address, "ipv6");
  return false;
}

const FORBIDDEN = "Cette adresse n'est pas un site public.";

/** Le contrôle se fait sur l'adresse réellement jointe : un nom qui change entre-temps ne passe pas. */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 4);
    if (!addresses.length || !addresses.every(({ address }) => isPublicAddress(address))) {
      return callback(new SupplierError(FORBIDDEN), "", 4);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

export function parsePublicUrl(value: string): URL {
  const text = value.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    throw new SupplierError("Lien incomplet.");
  }
  if (url.protocol !== "https:") throw new SupplierError("Le lien doit commencer par https://");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.username || url.password || (url.port && url.port !== "443")) throw new SupplierError(FORBIDDEN);
  if (isIP(host) || !host.includes(".")) throw new SupplierError(FORBIDDEN);
  return url;
}

type Options = { maxBytes?: number; accept?: string; deadline?: number };
export type Fetched = { url: URL; type: string; body: Buffer };

const DECODERS: Record<string, (body: Buffer, options: { maxOutputLength: number }) => Buffer> = {
  gzip: gunzipSync,
  "x-gzip": gunzipSync,
  deflate: inflateSync,
  br: brotliDecompressSync,
};

/** Lit une page d'un site public, sans jamais atteindre le réseau interne de l'hébergeur. */
export async function safeFetch(link: string | URL, options: Options = {}, hops = 0): Promise<Fetched> {
  const { maxBytes = 5_000_000, accept = "*/*", deadline = Date.now() + 12_000 } = options;
  const url = parsePublicUrl(String(link));
  const timeLeft = deadline - Date.now();
  if (timeLeft <= 0) throw new SupplierError("Le site met trop de temps à répondre.");

  const response = await new Promise<{ message: IncomingMessage; body: Buffer }>((resolve, reject) => {
    const req = request(
      url,
      {
        lookup: publicLookup,
        signal: AbortSignal.timeout(timeLeft),
        headers: { "User-Agent": "BackOfficeCatalogue/1.0", Accept: accept, "Accept-Encoding": "gzip, br" },
      },
      (message) => {
        const chunks: Buffer[] = [];
        let size = 0;
        message.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) req.destroy(new SupplierError("Ce fichier est trop lourd."));
          else chunks.push(chunk);
        });
        message.on("end", () => resolve({ message, body: Buffer.concat(chunks) }));
        message.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end();
  }).catch((error: unknown) => {
    if (error instanceof SupplierError) throw error;
    if (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name)) {
      throw new SupplierError("Le site met trop de temps à répondre.");
    }
    throw new SupplierError("Ce site ne répond pas. Vérifiez le lien.");
  });

  const { statusCode = 0, headers } = response.message;
  if (statusCode >= 300 && statusCode < 400 && headers.location) {
    if (hops >= 4) throw new SupplierError("Ce lien tourne en rond.");
    return safeFetch(new URL(headers.location, url), { ...options, deadline }, hops + 1);
  }
  if (statusCode === 401 || statusCode === 403 || statusCode === 429) {
    throw new RefusedError("Ce site refuse la lecture automatique. Demandez-lui un fichier CSV de son catalogue.");
  }
  if (statusCode !== 200) throw new SupplierError(`Ce lien ne mène à rien (erreur ${statusCode}).`);

  const decode = DECODERS[String(headers["content-encoding"] ?? "").toLowerCase()];
  try {
    const body = decode ? decode(response.body, { maxOutputLength: maxBytes * 4 }) : response.body;
    return { url, type: String(headers["content-type"] ?? "").toLowerCase(), body };
  } catch {
    throw new SupplierError("La réponse de ce site est illisible.");
  }
}
