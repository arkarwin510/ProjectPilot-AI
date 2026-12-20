import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthController } from './health/health.controller';
import { EMAIL_PROVIDER } from './mail/email-provider.interface';
import { InMemoryEmailProvider } from './mail/in-memory-email.provider';
import { SmtpEmailProvider } from './mail/smtp-email.provider';

@Global()
@Module({
  controllers: [HealthController],
  providers: [
    InMemoryEmailProvider,
    {
      provide: EMAIL_PROVIDER,
      inject: [ConfigService, InMemoryEmailProvider],
      useFactory: (config: ConfigService, memoryProvider: InMemoryEmailProvider) => {
        const provider = config.get<string>('EMAIL_PROVIDER', 'smtp');
        if (provider === 'memory') return memoryProvider;
        return new SmtpEmailProvider(config);
      },
    },
  ],
  exports: [EMAIL_PROVIDER, InMemoryEmailProvider],
})
export class CommonModule {}
