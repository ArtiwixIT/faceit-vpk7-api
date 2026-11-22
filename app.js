const express = require('express');
const path = require('path');
const app = express()
const port = 3000

app.set('view engine', 'ejs');
app.set('views', './views');

app.get('/', (req, res) => {
  res.render('index', { example: 'yo bro'});
})

app.listen(port, () => {
  console.log(`App is running on port http://localhost:${port}`)
})