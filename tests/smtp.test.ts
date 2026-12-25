import { describe, it, expect } from 'vitest';
import { sendSmtpEmail, formatMimeMessage, generateRfcMessageId } from '../src/lib/mail/smtp';
import { SmtpConfig, OutboundMessage } from '../src/types';

describe('Gmail SMTP Transport & MIME Formatting', () => {
  it('generates compliant RFC Message-ID', () => {
    const id = generateRfcMessageId();
    expect(id).toMatch(/^<[0-9]+\.[a-z0-9-]+@yasajobpilot\.app>$/);
  });

  it('formats MIME message with multipart text, HTML, and base64 attachments', () => {
    const encoder = new TextEncoder();
    const pdfBytes = encoder.encode('%PDF-1.4 mock content');

    const message: OutboundMessage = {
      from: 'candidate@gmail.com',
      to: 'recruiter@company.com',
      subject: 'Application: Senior Software Engineer',
      text: 'Please find my CV attached.',
      html: '<p>Please find my CV attached.</p>',
      attachments: [
        {
          filename: 'Alex_CV.pdf',
          contentType: 'application/pdf',
          content: pdfBytes,
        },
      ],
    };

    const mime = formatMimeMessage(message, '<msg-123@yasajobpilot.app>');
    expect(mime).toContain('Subject: Application: Senior Software Engineer');
    expect(mime).toContain('Content-Type: multipart/mixed;');
    expect(mime).toContain('Content-Type: application/pdf; name="Alex_CV.pdf"');
    expect(mime).toContain('Content-Disposition: attachment; filename="Alex_CV.pdf"');
    expect(mime).toContain('Content-Transfer-Encoding: base64');
  });

  it('fails closed when SMTP secrets are missing without false success', async () => {
    const unconfiguredConfig: SmtpConfig = {
      host: 'smtp.gmail.com',
      port: 587,
      user: '', // Missing!
      pass: '',
      mockMode: false,
    };

    const message: OutboundMessage = {
      from: 'candidate@gmail.com',
      to: 'recruiter@company.com',
      subject: 'Test',
      text: 'Hello',
    };

    const result = await sendSmtpEmail(unconfiguredConfig, message);
    expect(result.success).toBe(false);
    expect(result.status).toBe('failed');
    expect(result.error).toContain('SMTP_CONFIG_MISSING');
  });

  it('supports mock transport in offline test mode', async () => {
    const mockConfig: SmtpConfig = {
      host: 'smtp.gmail.com',
      port: 587,
      user: 'test@gmail.com',
      pass: 'mock-pass',
      mockMode: true,
    };

    const message: OutboundMessage = {
      from: 'test@gmail.com',
      to: 'recruiter@company.com',
      subject: 'Test',
      text: 'Hello',
    };

    const result = await sendSmtpEmail(mockConfig, message);
    expect(result.success).toBe(true);
    expect(result.status).toBe('smtp_accepted');
    expect(result.smtpResponse).toContain('mock transport accepted');
  });
});
