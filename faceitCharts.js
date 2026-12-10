function buildChartsData(matches) {
  let wins = 0;
  let losses = 0;
  const mapStats = {};

  const chronological = [...matches].reverse();
  const matchLabels = [];
  const matchKdList = [];

  for (const item of chronological) {
    const s = item.stats;
    const isWin = s["Result"] === "1";
    const mapName = s["Map"].replace("de_", "");
    const kills = Number(s["Kills"]);
    const deaths = Number(s["Deaths"]);
    const kd = Number(s["K/D Ratio"]);
    const date = new Date(s["Match Finished At"]).toLocaleDateString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
    });

    if (isWin) {
      wins++;  
    } else {
      losses++;
    }

    matchLabels.push(`${date} (${mapName})`);
    matchKdList.push(kd);

    if (!mapStats[mapName]) {
      mapStats[mapName] = { count: 0, kills: 0, deaths: 0, kd: 0 };
    }
    mapStats[mapName].count++;
    mapStats[mapName].kills += kills;
    mapStats[mapName].deaths += deaths;
    mapStats[mapName].kd += kd;
  }

  const maps = Object.keys(mapStats);
  const avgKdByMap = maps.map((m) =>
    Number((mapStats[m].kd / mapStats[m].count).toFixed(2))
  );
  const avgKillsByMap = maps.map((m) =>
    Number((mapStats[m].kills / mapStats[m].count).toFixed(1))
  );
  const avgDeathsByMap = maps.map((m) =>
    Number((mapStats[m].deaths / mapStats[m].count).toFixed(1))
  );

  return {
    wins: wins,
    losses: losses,
    matchLabels: matchLabels,
    matchKdList: matchKdList,
    maps: maps,
    avgKdByMap: avgKdByMap,
    avgKillsByMap: avgKillsByMap,
    avgDeathsByMap: avgDeathsByMap,
  };
}

module.exports = {
  buildChartsData: buildChartsData,
};