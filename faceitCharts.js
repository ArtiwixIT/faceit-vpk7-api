const fs = require("fs");
const path = require("path");

function saveFaceitCsv(nickname, elo, matches) {
  const filePath = path.join(__dirname, "faceit_stats.csv");
  const header = "nickname,elo,map,kills,deaths,kd,result,date\n";

  const rows = matches
    .map((item) => {
      const s = item.stats;
      const resultText = s["Result"] === "1" ? "Win" : "Loss";
      const date = new Date(s["Match Finished At"]).toLocaleDateString("ru-RU");

      return `${nickname},${elo},${s["Map"]},${s["Kills"]},${s["Deaths"]},${s["K/D Ratio"]},${resultText},${date}`;
    })
    .join("\n");

  fs.writeFileSync(filePath, header + rows + "\n", "utf8");
}

module.exports = { saveFaceitCsv };
