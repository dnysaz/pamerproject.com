import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const FROM_NAME = process.env.SMTP_FROM_NAME || "PamerProject";
const FROM_EMAIL = process.env.SMTP_FROM_EMAIL || "noreply@pamerproject.com";

export async function sendResetPasswordEmail(
  to: string,
  resetLink: string,
  lang: string = "id"
): Promise<void> {
  const isEn = lang === "en";
  const subject = isEn
    ? "Reset Password - PamerProject"
    : "Reset Password - PamerProject";

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f5f5f5; margin: 0; padding: 0; }
        .container { max-width: 560px; margin: 40px auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
        .header { background: #dc2626; padding: 32px; text-align: center; }
        .header h1 { color: #fff; margin: 0; font-size: 20px; font-weight: 800; }
        .body { padding: 32px; }
        .body p { color: #374151; line-height: 1.6; font-size: 15px; margin: 0 0 16px; }
        .btn { display: inline-block; background: #dc2626; color: #fff !important; text-decoration: none; padding: 12px 32px; border-radius: 12px; font-weight: 700; font-size: 15px; }
        .btn:hover { background: #b91c1c; }
        .footer { padding: 24px 32px; border-top: 1px solid #e5e7eb; text-align: center; }
        .footer p { color: #9ca3af; font-size: 13px; margin: 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔐 Reset Password</h1>
        </div>
        <div class="body">
          <p>${isEn ? "Hello," : "Halo,"}</p>
          <p>${isEn
            ? "We received a request to reset your PamerProject account password."
            : "Kami menerima permintaan untuk mereset password akun PamerProject kamu."}</p>
          <p>${isEn
            ? "Click the button below to set a new password:"
            : "Klik tombol di bawah ini untuk membuat password baru:"}</p>
          <p style="text-align:center; margin: 24px 0;">
            <a href="${resetLink}" class="btn">${isEn ? "Reset Password" : "Reset Password"}</a>
          </p>
          <p style="color: #6b7280; font-size: 14px;">
            ${isEn
              ? "This link is valid for <strong>1 hour</strong>. If you did not request a password reset, please ignore this email."
              : "Link ini berlaku selama <strong>1 jam</strong>. Jika kamu tidak meminta reset password, abaikan email ini."}
          </p>
        </div>
        <div class="footer">
          <p>&copy; 2026 PamerProject &middot; Pamerkan Projectmu Disini!</p>
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `${isEn ? "Reset Password - PamerProject" : "Reset Password - PamerProject"}\n\n${isEn
    ? "We received a request to reset your PamerProject account password.\n\nClick the link below to set a new password:"
    : "Kami menerima permintaan reset password untuk akun kamu.\n\nKlik link berikut untuk membuat password baru:"}\n${resetLink}\n\n${isEn
      ? "This link is valid for 1 hour. If you did not request a password reset, please ignore this email."
      : "Link ini berlaku selama 1 jam. Jika kamu tidak meminta reset password, abaikan email ini."}`;

  await transporter.sendMail({
    from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
    to,
    subject,
    html,
    text,
  });
}
