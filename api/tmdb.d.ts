interface TmdbReq { method?: string; query?: Record<string, string | string[] | undefined> }
interface TmdbRes {
  setHeader(name: string, value: string): void;
  status(code: number): TmdbRes;
  json(body: unknown): unknown;
  end(): unknown;
}
export default function handler(req: TmdbReq, res: TmdbRes): Promise<unknown>;
