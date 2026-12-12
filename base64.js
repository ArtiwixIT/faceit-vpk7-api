const fs = require("fs");

if (fs.existsSync("./.env")) {
  const { loadEnvFile } = require("node:process");
  loadEnvFile("./.env");
}

const text = process.env.FACEIT_API_KEY_BASE64;
console.log(text);

//const encoded = Buffer.from(text, 'utf8').toString('base64');
//console.log(encoded);

const decoded = Buffer.from(text, 'base64').toString('utf8');
console.log(decoded)