import type { Router } from 'express';

type CommandInput = { params: Record<string, string>; query: Record<string, string | string[]>; body: unknown };
type CommandHandler = (input: CommandInput, result: CommandResult) => unknown;
type CommandError = (error: unknown, input: CommandInput, result: CommandResult, next: (error: unknown) => void) => void;

class CommandResult {
  private code = 200;
  private body: BodyInit | null = null;
  private headers = new Headers();

  status(code: number) {
    this.code = code;
    return this;
  }

  type(value: string) {
    this.headers.set('Content-Type', value === 'pdf' ? 'application/pdf' : value);
    return this;
  }

  attachment(filename: string) {
    this.headers.set('Content-Disposition', 'attachment; filename="' + filename + '"');
    return this;
  }

  json(value: unknown) {
    this.body = JSON.stringify(value);
    return this.type('application/json');
  }

  send(value: string | Uint8Array) {
    this.body = typeof value === 'string' ? value : new Uint8Array(value).buffer;
    return this;
  }

  sendStatus(code: number) { return this.status(code); }

  finish() { return new Response(this.body, { status: this.code, headers: this.headers }); }
}

export function localRouter() {
  const commands: { method: string; path: string[]; handle: CommandHandler }[] = [];
  const errors: CommandError[] = [];
  const segments = (path: string) => path.split('/').slice(1).filter(Boolean);
  const register = (method: string) => (path: string, handle: CommandHandler) =>
    commands.push({ method, path: segments(path), handle });
  // Shared command registrations use only these methods of the legacy router.
  const registrar = {
    get: register('GET'), post: register('POST'), put: register('PUT'), delete: register('DELETE'),
    use(handle: CommandError) { errors.push(handle); },
  } as unknown as Router;

  async function run(method: string, url: URL, body: unknown) {
    const actual = segments(url.pathname).slice(1);
    const command = commands.find(({ method: verb, path }) =>
      verb === method && path.length === actual.length && path.every((part, index) => part.startsWith(':') || part === actual[index]));
    if (!command) return new CommandResult().status(404).json({ error: 'Workspace command not found.' }).finish();
    const params = Object.fromEntries(command.path.flatMap((part, index) =>
      part.startsWith(':') ? [[part.slice(1), decodeURIComponent(actual[index] ?? '')]] : []));
    const query: CommandInput['query'] = Object.create(null);
    for (const key of new Set(url.searchParams.keys())) {
      const values = url.searchParams.getAll(key);
      query[key] = values.length > 1 ? values : (values[0] ?? '');
    }
    const input = { body, query, params };
    const result = new CommandResult();
    try {
      await command.handle(input, result);
    } catch (error) {
      let forwarded = true;
      for (const handle of errors) {
        let next = false;
        handle(error, input, result, () => { next = true; });
        forwarded = next;
        if (!forwarded) break;
      }
      if (forwarded) {
        console.error('Workspace command failed.', error);
        return new CommandResult().status(500).json({ error: 'Couldn’t complete this workspace action.' }).finish();
      }
    }
    return result.finish();
  }

  return { registrar, run };
}
