// Separate, replaceable year data. Government calendar is a reminder, not a school closure rule.
const source = "https://www.dgpa.gov.tw/information?pid=12685&uid=55";
export const holidayYears = {
  2026: {
    source,
    updatedAt: "2026-09-12",
    status: "loaded",
    dates: {
      "2026-01-01": "開國紀念日",
      "2026-02-15": "小年夜",
      "2026-02-16": "除夕",
      "2026-02-17": "春節",
      "2026-02-18": "春節",
      "2026-02-19": "春節",
      "2026-02-20": "春節補假",
      "2026-02-27": "和平紀念日補假",
      "2026-02-28": "和平紀念日",
      "2026-04-03": "兒童節補假",
      "2026-04-04": "兒童節",
      "2026-04-05": "清明節",
      "2026-04-06": "清明節補假",
      "2026-05-01": "勞動節",
      "2026-06-19": "端午節",
      "2026-09-25": "中秋節",
      "2026-09-28": "孔子誕辰紀念日／教師節",
      "2026-10-09": "國慶日補假",
      "2026-10-10": "國慶日",
      "2026-10-25": "臺灣光復暨金門古寧頭大捷紀念日",
      "2026-10-26": "光復紀念日補假",
      "2026-12-25": "行憲紀念日",
    },
  },
};
export const holidayFor = (date) =>
  holidayYears[Number(date.slice(0, 4))]?.dates[date] || "";
export function holidayStatus(dates) {
  const years = [...new Set(dates.map((d) => Number(d.slice(0, 4))))];
  return years
    .map((y) =>
      holidayYears[y] ? `${y} 假日資料已載入` : `${y} 國定假日資料尚未載入`,
    )
    .join(" · ");
}
