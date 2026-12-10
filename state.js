const LIWState = (() => {
  const VERSION = 1;
  const KEY = "lifeInWeeks.state.v1";
  const { LIMITS, dayNumber, today, weekIndex } = LIWCalendar;

  function requireValue(condition, message) {
    if (!condition) throw new Error(message);
  }

  function normalizeSettings(settings) {
    requireValue(settings, "缺少基础设置。");
    const { birthDate, totalWeeks, colsPerRow } = settings;
    const birth = dayNumber(birthDate);
    requireValue(birth !== null && birth <= dayNumber(today()), "出生日期无效或晚于今天。");
    requireValue(Number.isInteger(totalWeeks) && totalWeeks >= LIMITS.minWeeks && totalWeeks <= LIMITS.maxWeeks,
      `总周数须为 ${LIMITS.minWeeks}–${LIMITS.maxWeeks} 之间的整数。`);
    requireValue(Number.isInteger(colsPerRow) && colsPerRow >= LIMITS.minColumns && colsPerRow <= LIMITS.maxColumns,
      `列数须为 ${LIMITS.minColumns}–${LIMITS.maxColumns} 之间的整数。`);
    return { birthDate, totalWeeks, colsPerRow };
  }

  function text(value, message) {
    requireValue(typeof value === "string", message);
    return value;
  }

  function color(value) {
    requireValue(typeof value === "string" && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value), "颜色格式无效。");
    return value.length === 4 ? "#" + [...value.slice(1)].map((digit) => digit.repeat(2)).join("") : value;
  }

  function normalizeCategory(category, ids) {
    requireValue(category && typeof category.id === "string" && category.id.trim() && !ids.has(category.id),
      "分类缺少唯一 ID 或 ID 重复。");
    requireValue(category.active === undefined || typeof category.active === "boolean", "分类开关格式无效。");
    ids.add(category.id);
    return {
      id: category.id,
      name: text(category.name, "分类名称格式无效。"),
      active: category.active ?? false,
    };
  }

  function recordDate(value, week, birth) {
    if (value !== undefined && value !== "") {
      const day = dayNumber(value);
      requireValue(day !== null && day >= birth, "记录日期无效或早于出生日期。");
      return { date: value, week: weekIndex(birth, day) };
    }
    requireValue(Number.isSafeInteger(week) && week >= 0 && birth + week * 7 <= dayNumber("9999-12-31"),
      "记录缺少有效日期或周索引。");
    return { date: "", week };
  }

  function normalizeState(state) {
    requireValue(state?.meta?.schemaVersion === VERSION, "文件缺少版本或使用了不支持的数据版本。");
    const settings = normalizeSettings(state.settings);
    const birth = dayNumber(settings.birthDate);
    requireValue(Array.isArray(state.layers) && Array.isArray(state.annotations), "缺少层级或标注列表。");

    const layerIds = new Set();
    const layers = state.layers.map((layer) => {
      const category = normalizeCategory(layer, layerIds);
      const defaultColor = color(layer.defaultColor);
      requireValue(Array.isArray(layer.ranges), "层级缺少时间段列表。");
      const ranges = layer.ranges.map((range) => {
        requireValue(range, "时间段格式无效。");
        let start = recordDate(range.startDate, range.start, birth);
        let end = recordDate(range.endDate, range.end, birth);
        const dayOf = (point) => point.date ? dayNumber(point.date) : birth + point.week * 7;
        if (dayOf(start) > dayOf(end)) [start, end] = [end, start];
        return {
          start: start.week,
          end: end.week,
          startDate: start.date,
          endDate: end.date,
          label: text(range.label, "时间段标签格式无效。"),
          color: color(range.color ?? defaultColor),
        };
      });
      return { ...category, defaultColor, ranges };
    });

    const annotationIds = new Set();
    const annotations = state.annotations.map((annotation) => {
      const category = normalizeCategory(annotation, annotationIds);
      const icon = text(annotation.icon, "标注图标格式无效。");
      requireValue(Array.isArray(annotation.events), "标注缺少事件列表。");
      const events = annotation.events.map((event) => {
        requireValue(event, "事件格式无效。");
        return {
          ...recordDate(event.date, event.week, birth),
          label: text(event.label, "事件标签格式无效。"),
          icon: text(event.icon ?? icon, "事件图标格式无效。"),
        };
      });
      return { ...category, icon, events };
    });

    return { meta: { schemaVersion: VERSION }, settings, layers, annotations };
  }

  return { VERSION, KEY, normalizeSettings, normalizeState };
})();
