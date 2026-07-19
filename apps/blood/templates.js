/**
 * 亲戚关系正则模板（中文问句 → 图谱路径）
 *
 * 同义词集合：
 *   F = (?:爸|爸爸|父亲|老子)   M = (?:妈|妈妈|母亲|老妈)
 *
 * 暴露：window.BLOOD_TEMPLATES = [{ re, path, gender }, ...]
 */
(function () {
  const F = '(?:爸|爸爸|父亲|老子)';
  const M = '(?:妈|妈妈|母亲|老妈)';

  window.BLOOD_TEMPLATES = [
    // ===== 直系长辈（单代）含叠词同义词 =====
    { re: new RegExp(`^我?${F}$`),  path: [{ rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${M}$`),  path: [{ rel: 'mother' }], gender: 'female' },

    // ===== 直系祖辈（整体词）=====
    { re: /^我?(?:爷|爷爷|祖父)$/,  path: [{ rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:奶|奶奶|祖母)$/,  path: [{ rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:外公|姥爷)$/,     path: [{ rel: 'mother' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:外婆|姥姥)$/,     path: [{ rel: 'mother' }, { rel: 'mother' }], gender: 'female' },

    // ===== 组合问法：X 的 Y（直系长辈）=====
    { re: new RegExp(`^我?${F}(?:的)?${F}$`), path: [{ rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${F}(?:的)?${M}$`), path: [{ rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: new RegExp(`^我?${M}(?:的)?${F}$`), path: [{ rel: 'mother' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${M}(?:的)?${M}$`), path: [{ rel: 'mother' }, { rel: 'mother' }], gender: 'female' },

    // 三层组合：爸的爸的爸 = 曾祖父
    { re: new RegExp(`^我?${F}(?:的)?${F}(?:的)?${F}$`), path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${F}(?:的)?${F}(?:的)?${M}$`), path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: new RegExp(`^我?${M}(?:的)?${F}(?:的)?${F}$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${M}(?:的)?${F}(?:的)?${M}$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },

    // 四层组合：妈的太爷 = 外高祖父
    { re: new RegExp(`^我?${M}(?:的)?(?:太爷|太爷爷|曾祖父)$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${M}(?:的)?(?:太奶|太奶奶|曾祖母)$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },

    // 整体词：曾祖 / 高祖
    { re: /^我?(?:曾祖父|太爷|太爷爷)$/,   path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:曾祖母|太奶|太奶奶)$/,   path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:外曾祖父)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:外曾祖母)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:高祖父)$/,               path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:高祖母)$/,               path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:外高祖父)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:外高祖母)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },

    // ===== 父母的兄弟姐妹（整体词）=====
    { re: /^我?(?:伯伯|伯父)$/,    path: [{ rel: 'father' }, { rel: 'brother.older' }], gender: 'male' },
    { re: /^我?(?:叔叔|叔父)$/,    path: [{ rel: 'father' }, { rel: 'brother.younger' }], gender: 'male' },
    { re: /^我?(?:姑姑|姑母)$/,    path: [{ rel: 'father' }, { rel: 'sister.older' }], gender: 'female' },
    { re: /^我?(?:舅舅|舅父)$/,    path: [{ rel: 'mother' }, { rel: 'brother.older' }], gender: 'male' },
    { re: /^我?(?:姨妈|姨母)$/,    path: [{ rel: 'mother' }, { rel: 'sister.younger' }], gender: 'female' },

    // ===== 组合问法：X 的兄弟姐妹 =====
    { re: new RegExp(`^我?${F}(?:的)?(?:哥|哥哥|兄)$`),        path: [{ rel: 'father' }, { rel: 'brother.older' }], gender: 'male' },
    { re: new RegExp(`^我?${F}(?:的)?(?:弟|弟弟)$`),          path: [{ rel: 'father' }, { rel: 'brother.younger' }], gender: 'male' },
    { re: new RegExp(`^我?${F}(?:的)?(?:姐|姐姐|妹|妹妹)$`),  path: [{ rel: 'father' }, { rel: 'sister.older' }], gender: 'female' },
    { re: new RegExp(`^我?${M}(?:的)?(?:哥|哥哥|兄)$`),        path: [{ rel: 'mother' }, { rel: 'brother.older' }], gender: 'male' },
    { re: new RegExp(`^我?${M}(?:的)?(?:姐|姐姐|妹|妹妹)$`),  path: [{ rel: 'mother' }, { rel: 'sister.younger' }], gender: 'female' },

    // ===== 父母的兄弟姐妹的配偶（整体词）=====
    { re: /^我?(?:伯母|伯娘)$/,   path: [{ rel: 'father' }, { rel: 'brother.older' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:婶婶|婶母)$/,   path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:姑父)$/,        path: [{ rel: 'father' }, { rel: 'sister.older' }, { rel: 'spouse' }], gender: 'male' },
    { re: /^我?(?:舅妈|舅母)$/,   path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:姨父|姨丈)$/,   path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'spouse' }], gender: 'male' },

    // ===== 父母的兄弟姐妹的子女（堂表）=====
    { re: /^我?(?:伯伯|伯父)(?:的)?(?:儿子)$/,    path: [{ rel: 'father' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:伯伯|伯父)(?:的)?(?:女儿)$/,    path: [{ rel: 'father' }, { rel: 'brother.older' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:叔叔|叔父)(?:的)?(?:儿子)$/,    path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:叔叔|叔父)(?:的)?(?:女儿)$/,    path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:姑姑|姑母)(?:的)?(?:儿子)$/,    path: [{ rel: 'father' }, { rel: 'sister.older' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:姑姑|姑母)(?:的)?(?:女儿)$/,    path: [{ rel: 'father' }, { rel: 'sister.older' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:舅舅|舅父)(?:的)?(?:儿子)$/,    path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:舅舅|舅父)(?:的)?(?:女儿)$/,    path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:姨妈|姨母)(?:的)?(?:儿子)$/,    path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:姨妈|姨母)(?:的)?(?:女儿)$/,    path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'daughter' }], gender: 'female' },

    // ===== 堂表直查 =====
    { re: /^我?(?:堂哥|堂兄|堂弟)$/,   path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:堂姐|堂妹)$/,        path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:表哥|表兄|表弟)$/,   path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:表姐|表妹)$/,        path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'daughter' }], gender: 'female' },

    // ===== 自己的兄弟姐妹 =====
    { re: /^我?(?:哥|哥哥)$/,  path: [{ rel: 'brother.older' }], gender: 'male' },
    { re: /^我?(?:姐|姐姐)$/,  path: [{ rel: 'sister.older' }], gender: 'female' },
    { re: /^我?(?:弟|弟弟)$/,  path: [{ rel: 'brother.younger' }], gender: 'male' },
    { re: /^我?(?:妹|妹妹)$/,  path: [{ rel: 'sister.younger' }], gender: 'female' },

    // ===== 兄弟姐妹的配偶 =====
    { re: /^我?(?:哥|哥哥)(?:的)?(?:老婆|妻子|媳妇)$/,  path: [{ rel: 'brother.older' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:弟|弟弟)(?:的)?(?:老婆|妻子|媳妇)$/,  path: [{ rel: 'brother.younger' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:姐|姐姐)(?:的)?(?:老公|丈夫)$/,        path: [{ rel: 'sister.older' }, { rel: 'spouse' }], gender: 'male' },
    { re: /^我?(?:妹|妹妹)(?:的)?(?:老公|丈夫)$/,        path: [{ rel: 'sister.younger' }, { rel: 'spouse' }], gender: 'male' },

    // ===== 兄弟姐妹的子女（侄甥）=====
    { re: /^我?(?:哥|哥哥|弟|弟弟)(?:的)?(?:儿子)$/,  path: [{ rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:哥|哥哥|弟|弟弟)(?:的)?(?:女儿)$/,  path: [{ rel: 'brother.older' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:姐|姐姐|妹|妹妹)(?:的)?(?:儿子)$/,  path: [{ rel: 'sister.older' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:姐|姐姐|妹|妹妹)(?:的)?(?:女儿)$/,  path: [{ rel: 'sister.older' }, { rel: 'daughter' }], gender: 'female' },
  ];
})();
