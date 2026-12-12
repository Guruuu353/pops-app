// Tiny SMTP client (no dependencies). Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM.
// SMTP_SECURE: "ssl" (port 465, default for 465), "starttls" (default otherwise), "none" (testing only).
const net = require('node:net');
const tls = require('node:tls');
const crypto = require('node:crypto');

const configured = (env = process.env) => !!(env.SMTP_HOST && env.SMTP_FROM);
const b64 = (b) => Buffer.from(b).toString('base64').replace(/(.{76})/g, '$1\r\n');
const hdr = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=');

function build({ from, to, subject, text, html, attachments = [] }) {
  const bd = 'b' + crypto.randomBytes(12).toString('hex'), alt = 'a' + crypto.randomBytes(12).toString('hex');
  let m = `From: ${from}\r\nTo: ${to}\r\nSubject: ${hdr(subject)}\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <${crypto.randomBytes(12).toString('hex')}@patteconservation.org>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="${bd}"\r\n\r\n`;
  m += `--${bd}\r\nContent-Type: multipart/alternative; boundary="${alt}"\r\n\r\n--${alt}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(text)}\r\n`;
  if (html) m += `--${alt}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(html)}\r\n`;
  m += `--${alt}--\r\n`;
  for (const a of attachments) m += `--${bd}\r\nContent-Type: ${a.type}; name="${a.name}"\r\nContent-Disposition: attachment; filename="${a.name}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(a.data)}\r\n`;
  return m + `--${bd}--\r\n`;
}

function send(msg, env = process.env) {
  return new Promise((resolve, reject) => {
    if (!configured(env)) return reject(new Error('Email is not set up on the server (SMTP_HOST and SMTP_FROM).'));
    const port = +env.SMTP_PORT || 587, mode = env.SMTP_SECURE || (port === 465 ? 'ssl' : 'starttls');
    const fromAddr = (/<([^>]+)>/.exec(env.SMTP_FROM) || [0, env.SMTP_FROM])[1], toAddr = (/<([^>]+)>/.exec(msg.to) || [0, msg.to])[1];
    let sock = mode === 'ssl' ? tls.connect({ host: env.SMTP_HOST, port, servername: env.SMTP_HOST }) : net.connect({ host: env.SMTP_HOST, port });
    let buf = '', waiter = null, done = false;
    const fin = (err) => { if (done) return; done = true; try { sock.destroy(); } catch (e) { /* closed */ } err ? reject(err) : resolve(true); };
    const attach = (s) => { s.setEncoding('utf8'); s.on('data', (d) => { buf += d; check(); }); s.on('error', fin); s.setTimeout(30000, () => fin(new Error('Email server timed out'))); };
    const check = () => { const lines = buf.split('\r\n'); if (lines.length < 2) return; const last = lines[lines.length - 2]; if (/^\d{3} /.test(last) && waiter) { const w = waiter; waiter = null; const r = buf; buf = ''; w(r); } };
    const read = () => new Promise((ok) => { waiter = ok; check(); });
    const cmd = async (c, expect) => { if (c) sock.write(c + '\r\n'); const r = await read(); if (!String(r).trim().split('\r\n').pop().startsWith(String(expect))) throw new Error('Email server said: ' + String(r).trim().split('\r\n').pop()); return r; };
    attach(sock);
    (async () => {
      await read(); let r = await cmd('EHLO patteconservation.org', 250);
      if (mode === 'starttls') { await cmd('STARTTLS', 220); sock.removeAllListeners('data'); sock = tls.connect({ socket: sock, servername: env.SMTP_HOST }); attach(sock); await new Promise((ok) => sock.once('secureConnect', ok)); r = await cmd('EHLO patteconservation.org', 250); }
      if (env.SMTP_USER) { await cmd('AUTH LOGIN', 334); await cmd(Buffer.from(env.SMTP_USER).toString('base64'), 334); await cmd(Buffer.from(env.SMTP_PASS || '').toString('base64'), 235); }
      await cmd(`MAIL FROM:<${fromAddr}>`, 250); await cmd(`RCPT TO:<${toAddr}>`, 250); await cmd('DATA', 354);
      sock.write(build({ ...msg, from: env.SMTP_FROM }).replace(/\r\n\./g, '\r\n..') + '\r\n.\r\n'); await read(); await cmd('QUIT', 221).catch(() => {});
      fin();
    })().catch(fin);
  });
}
module.exports = { send, configured, build };
