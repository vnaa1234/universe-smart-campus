const nodemailer = require('nodemailer');
require('dotenv').config();

let transporter = null;

function getTransporter() {
    if (!transporter) {
        transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASS
            }
        });
    }
    return transporter;
}

const sendOTPEmail = async (to, otp, purpose = 'signup') => {
    const subject = purpose === 'forgot_password'
        ? 'UniVerse - Password Reset OTP'
        : 'UniVerse - Email Verification OTP';

    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f5f7; margin: 0; padding: 20px; }
            .container { max-width: 500px; margin: 0 auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.1); }
            .header { background: linear-gradient(135deg, #667eea, #764ba2); padding: 30px; text-align: center; }
            .header h1 { color: white; margin: 0; font-size: 28px; }
            .header p { color: rgba(255,255,255,0.8); margin: 5px 0 0; }
            .body { padding: 40px 30px; text-align: center; }
            .otp-box { background: #f5f5f7; border-radius: 12px; padding: 20px; margin: 25px 0; }
            .otp-code { font-size: 48px; font-weight: 700; letter-spacing: 12px; color: #667eea; }
            .expiry { color: #86868b; font-size: 14px; margin-top: 10px; }
            .warning { background: #fff3cd; border-radius: 8px; padding: 12px; font-size: 13px; color: #856404; margin-top: 20px; }
            .footer { background: #f5f5f7; padding: 20px; text-align: center; color: #86868b; font-size: 12px; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>🎓 UniVerse</h1>
                <p>${purpose === 'forgot_password' ? 'Password Reset Request' : 'Email Verification'}</p>
            </div>
            <div class="body">
                <h2>Your OTP Code</h2>
                <p>Use the following OTP to ${purpose === 'forgot_password' ? 'reset your password' : 'verify your email'}:</p>
                <div class="otp-box">
                    <div class="otp-code">${otp}</div>
                    <div class="expiry">⏱️ Valid for 5 minutes only</div>
                </div>
                <div class="warning">
                    ⚠️ Never share this OTP with anyone. UniVerse will never ask for your OTP.
                </div>
            </div>
            <div class="footer">
                &copy; 2025 UniVerse Educational Management System
            </div>
        </div>
    </body>
    </html>`;

    try {
        const t = getTransporter();
        await t.sendMail({
            from: `"UniVerse" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            html: htmlContent
        });
        console.log(`📧 OTP email sent to: ${to}`);
        return true;
    } catch (err) {
        console.error('❌ Email send failed:', err.message);
        // Fallback: log to console so development still works
        console.log('\n══════════════════════════════════════');
        console.log('📧 EMAIL FAILED - OTP FOR DEVELOPMENT:');
        console.log(`   Email: ${to}`);
        console.log(`   OTP:   ${otp}`);
        console.log('══════════════════════════════════════\n');
        return false;
    }
};

module.exports = { sendOTPEmail };