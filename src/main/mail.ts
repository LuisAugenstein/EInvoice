import { basename } from 'node:path';
import nodemailer from 'nodemailer';
import type { SendMailRequest } from '../shared/einvoice-api';
import { i18n } from '../shared/i18n';
import type { MailConfig } from './config';

export async function sendInvoiceMail(config: MailConfig, request: SendMailRequest): Promise<void> {
  if (!request.to || !request.subject || !request.attachmentPath) {
    throw new Error(i18n.errors.incompleteMailData);
  }

  const transporter = nodemailer.createTransport({
    host: config.smtpServer,
    port: config.port,
    secure: config.secure ?? config.port === 465,
    auth: config.username
      ? {
          user: config.username,
          pass: config.password,
        }
      : undefined,
  });

  try {
    await transporter.sendMail({
      from: config.username,
      to: request.to,
      subject: request.subject,
      text: request.body,
      attachments: [
        {
          filename: basename(request.attachmentPath),
          path: request.attachmentPath,
        },
      ],
    });
  } finally {
    transporter.close();
  }
}
