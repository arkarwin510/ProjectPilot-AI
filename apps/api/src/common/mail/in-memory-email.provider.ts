import { Injectable } from '@nestjs/common';
import { EmailMessage, EmailProvider } from './email-provider.interface';

@Injectable()
export class InMemoryEmailProvider implements EmailProvider {
  readonly sent: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }

  clear(): void {
    this.sent.length = 0;
  }
}
