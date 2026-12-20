import type { AddressInfo } from 'node:net';
import type { ParsedMail } from 'mailparser';
import { simpleParser } from 'mailparser';
import { SMTPServer, type SMTPServerOptions } from 'smtp-server';

export interface MockSmtpServer {
  port: number;
  username: string;
  password: string;
  waitForMessage(timeoutMs?: number): Promise<ParsedMail>;
  close(): Promise<void>;
}

export async function startMockSmtp(
  username = 'e2e-sender@example.com',
  password = 'e2e-password',
): Promise<MockSmtpServer> {
  const messages: ParsedMail[] = [];
  const waiters: Array<(mail: ParsedMail) => void> = [];

  const options: SMTPServerOptions = {
    secure: false,
    authOptional: false,
    disabledCommands: ['STARTTLS'],
    onAuth(auth, _session, callback) {
      if (auth.username === username && auth.password === password) {
        callback(null, { user: auth.username });
      } else {
        callback(new Error('Ungültige SMTP-Zugangsdaten'));
      }
    },
    onData(stream, _session, callback) {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      stream.on('end', () => {
        void simpleParser(Buffer.concat(chunks))
          .then((mail) => {
            const waiter = waiters.shift();
            if (waiter) {
              waiter(mail);
            } else {
              messages.push(mail);
            }
            callback();
          })
          .catch((error: unknown) => callback(error as Error));
      });
    },
  };

  const server = new SMTPServer(options);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.server.address() as AddressInfo;

  return {
    port: address.port,
    username,
    password,
    waitForMessage(timeoutMs = 15_000) {
      if (messages.length > 0) {
        return Promise.resolve(messages.shift() as ParsedMail);
      }
      return new Promise<ParsedMail>((resolve, reject) => {
        let onMessage: (mail: ParsedMail) => void;
        const timer = setTimeout(() => {
          const index = waiters.indexOf(onMessage);
          if (index >= 0) {
            waiters.splice(index, 1);
          }
          reject(new Error('Keine E-Mail innerhalb des Timeouts empfangen.'));
        }, timeoutMs);
        onMessage = (mail: ParsedMail) => {
          clearTimeout(timer);
          resolve(mail);
        };
        waiters.push(onMessage);
      });
    },
    close() {
      return new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
