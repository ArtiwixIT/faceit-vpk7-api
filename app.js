const express = require('express');
const path = require('path');
const app = express()
const port = 3000

const { loadEnvFile } = require('node:process');
loadEnvFile('./.env');

app.set('view engine', 'ejs');
app.set('views', './views');

// app.get('/', (req, res) => {
//   res.render('index', { example: 'yo bro'});
// });

app.get('/faceit/:nickname', async (req, res) => {
    const nickname = req.params.nickname;
    const apiKey = process.env.FACEIT_API_KEY;

    try {
        const response = await axios.get('https://open.faceit.com/data/v4/players', {
            params: { nickname: nickname },
            headers: { 'Authorization': `Bearer ${apiKey}` }
        });

        res.render('faceit', { player: response.data });
    } catch (error) {
        console.error('Ошибка Faceit API:', error.response ? error.response.data : error.message);
        res.status(500).send('Не удалось получить данные. Проверь ник или ключ.');
    }
});

app.listen(port, () => {
  console.log(`App is running on port http://localhost:${port}`)
  console.log(process.env.PORT);
});

//https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/?key=6E63339CF751E09F8510794037C4F23E&steamid=76561198615167322&format=json
//Your Steam Web API Key
//Key: 6E63339CF751E09F8510794037C4F23E
//Domain Name: SteamWebAPILocalKey
// 76561198261011518

//https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/?key=6E63339CF751E09F8510794037C4F23E&steamid=76561198261011518&include_appinfo&format=json
//https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/?key=6E63339CF751E09F8510794037C4F23E&steamid=76561198261011518&include_appinfo=true&format=json
//https://media.steampowered.com/steamcommunity/public/images/apps/70/95be6d131fc61f145797317ca437c9765f24b41c.jpg
