/**
 * 模板家族数据：31 节点 + 48 条边
 *
 * 节点字段：
 *   id          唯一标识（用于边的 source/target）
 *   name        显示名（如"妈妈"、"外公"）
 *   gender      male / female
 *   generation  辈分（1=高祖，2=曾祖，3=祖，4=父，5=自己这辈）
 *   is_self     是否为"自己"节点（仅 self 为 true）
 *   birth_year  出生年（用于兄弟姐妹长幼判定，比如伯伯 birth_year < 父亲）
 *
 * 边字段：
 *   source, target  节点 id
 *   type            parent_of（父母→子女）/ spouse_of（配偶，双向）
 *
 * 设计取舍：
 *   - sibling_of 不显式存储，运行时由"共享父母"推导
 *   - 父系/母系完全对称（高祖/外高祖、曾祖/外曾祖、祖/外祖 都齐）
 *   - 姻亲（伯母/婶婶/姑父/舅妈/姨父）只挂载到配偶，不延伸到其原生家庭
 */
window.FAMILY = {
  nodes: [
    // ===== Gen 1: 高祖辈（4）=====
    { id: 'ggfa',  name: '高祖父',   gender: 'male',   generation: 1, birth_year: 1900 },
    { id: 'ggmo',  name: '高祖母',   gender: 'female', generation: 1, birth_year: 1902 },
    { id: 'mggfa', name: '外高祖父', gender: 'male',   generation: 1, birth_year: 1901 },
    { id: 'mggmo', name: '外高祖母', gender: 'female', generation: 1, birth_year: 1903 },

    // ===== Gen 2: 曾祖辈（4）=====
    { id: 'gfa',  name: '曾祖父',   gender: 'male',   generation: 2, birth_year: 1925 },
    { id: 'gmo',  name: '曾祖母',   gender: 'female', generation: 2, birth_year: 1927 },
    { id: 'mgfa', name: '外曾祖父', gender: 'male',   generation: 2, birth_year: 1926 },
    { id: 'mgmo', name: '外曾祖母', gender: 'female', generation: 2, birth_year: 1928 },

    // ===== Gen 3: 祖辈（4）=====
    { id: 'ffa', name: '爷爷', gender: 'male',   generation: 3, birth_year: 1950 },
    { id: 'fmo', name: '奶奶', gender: 'female', generation: 3, birth_year: 1952 },
    { id: 'mfa', name: '外公', gender: 'male',   generation: 3, birth_year: 1951 },
    { id: 'mmo', name: '外婆', gender: 'female', generation: 3, birth_year: 1953 },

    // ===== Gen 4: 父辈（12）=====
    // 父系（爷爷、奶奶的孩子）
    { id: 'bo',     name: '伯伯', gender: 'male',   generation: 4, birth_year: 1970 },  // 父亲之兄
    { id: 'father', name: '父亲', gender: 'male',   generation: 4, birth_year: 1975 },
    { id: 'shu',    name: '叔叔', gender: 'male',   generation: 4, birth_year: 1980 },  // 父亲之弟
    { id: 'gu',     name: '姑姑', gender: 'female', generation: 4, birth_year: 1973 },  // 父亲之姐（年长）
    // 父系姻亲
    { id: 'bosp',  name: '伯母', gender: 'female', generation: 4, birth_year: 1971 },
    { id: 'shusp', name: '婶婶', gender: 'female', generation: 4, birth_year: 1981 },
    { id: 'gusp',  name: '姑父', gender: 'male',   generation: 4, birth_year: 1977 },
    // 母系（外公、外婆的孩子）
    { id: 'jiu',    name: '舅舅', gender: 'male',   generation: 4, birth_year: 1972 },  // 母亲之兄
    { id: 'mother', name: '母亲', gender: 'female', generation: 4, birth_year: 1977 },
    { id: 'yi',     name: '姨妈', gender: 'female', generation: 4, birth_year: 1982 },  // 母亲之妹
    // 母系姻亲
    { id: 'jiusp', name: '舅妈', gender: 'female', generation: 4, birth_year: 1973 },
    { id: 'yisp',  name: '姨父', gender: 'male',   generation: 4, birth_year: 1981 },

    // ===== Gen 5: 自己这一辈（7 + 5 堂表 = 12）=====
    { id: 'bro_e', name: '哥哥', gender: 'male',   generation: 5, birth_year: 1997 },
    { id: 'sis_e', name: '姐姐', gender: 'female', generation: 5, birth_year: 1998 },
    { id: 'self',  name: '自己', gender: 'male',   generation: 5, birth_year: 2000, is_self: true },
    { id: 'bro_y', name: '弟弟', gender: 'male',   generation: 5, birth_year: 2003 },
    { id: 'sis_y', name: '妹妹', gender: 'female', generation: 5, birth_year: 2005 },
    // 堂表（父系兄弟的子女 = 堂，父系姐妹/母系的子女 = 表）
    { id: 'tang',     name: '堂哥', gender: 'male',   generation: 5, birth_year: 2001 },  // 叔叔之子
    { id: 'tang_bo',  name: '堂哥', gender: 'male',   generation: 5, birth_year: 1999 },  // 伯伯之子（年长于自己）
    { id: 'biao',     name: '表姐', gender: 'female', generation: 5, birth_year: 2002 },  // 姨妈之女
    { id: 'biao_gu',  name: '表弟', gender: 'male',   generation: 5, birth_year: 2004 },  // 姑姑之子
    { id: 'biao_jiu', name: '表哥', gender: 'male',   generation: 5, birth_year: 1998 },  // 舅舅之子
  ],

  edges: [
    // ===== parent_of: 高祖 → 曾祖 =====
    { source: 'ggfa',  target: 'gfa',  type: 'parent_of' },
    { source: 'ggmo',  target: 'gfa',  type: 'parent_of' },
    { source: 'mggfa', target: 'mgfa', type: 'parent_of' },
    { source: 'mggmo', target: 'mgfa', type: 'parent_of' },

    // ===== parent_of: 曾祖 → 祖辈 =====
    { source: 'gfa',  target: 'ffa', type: 'parent_of' },
    { source: 'gmo',  target: 'ffa', type: 'parent_of' },
    { source: 'mgfa', target: 'mfa', type: 'parent_of' },
    { source: 'mgmo', target: 'mfa', type: 'parent_of' },

    // ===== parent_of: 祖辈 → 父辈（父系）=====
    { source: 'ffa', target: 'bo',     type: 'parent_of' },
    { source: 'fmo', target: 'bo',     type: 'parent_of' },
    { source: 'ffa', target: 'father', type: 'parent_of' },
    { source: 'fmo', target: 'father', type: 'parent_of' },
    { source: 'ffa', target: 'shu',    type: 'parent_of' },
    { source: 'fmo', target: 'shu',    type: 'parent_of' },
    { source: 'ffa', target: 'gu',     type: 'parent_of' },
    { source: 'fmo', target: 'gu',     type: 'parent_of' },

    // ===== parent_of: 祖辈 → 父辈（母系）=====
    { source: 'mfa', target: 'jiu',    type: 'parent_of' },
    { source: 'mmo', target: 'jiu',    type: 'parent_of' },
    { source: 'mfa', target: 'mother', type: 'parent_of' },
    { source: 'mmo', target: 'mother', type: 'parent_of' },
    { source: 'mfa', target: 'yi',     type: 'parent_of' },
    { source: 'mmo', target: 'yi',     type: 'parent_of' },

    // ===== parent_of: 父母 → 自己 + 兄弟姐妹 =====
    { source: 'father', target: 'bro_e', type: 'parent_of' },
    { source: 'mother', target: 'bro_e', type: 'parent_of' },
    { source: 'father', target: 'sis_e', type: 'parent_of' },
    { source: 'mother', target: 'sis_e', type: 'parent_of' },
    { source: 'father', target: 'self',  type: 'parent_of' },
    { source: 'mother', target: 'self',  type: 'parent_of' },
    { source: 'father', target: 'bro_y', type: 'parent_of' },
    { source: 'mother', target: 'bro_y', type: 'parent_of' },
    { source: 'father', target: 'sis_y', type: 'parent_of' },
    { source: 'mother', target: 'sis_y', type: 'parent_of' },

    // ===== parent_of: 叔叔/婶婶 → 堂哥；伯伯/伯母 → 堂哥；姨妈/姨父 → 表姐；姑姑/姑父 → 表弟；舅舅/舅妈 → 表哥 =====
    { source: 'shu',    target: 'tang',     type: 'parent_of' },
    { source: 'shusp',  target: 'tang',     type: 'parent_of' },
    { source: 'bo',     target: 'tang_bo',  type: 'parent_of' },
    { source: 'bosp',   target: 'tang_bo',  type: 'parent_of' },
    { source: 'yi',     target: 'biao',     type: 'parent_of' },
    { source: 'yisp',   target: 'biao',     type: 'parent_of' },
    { source: 'gu',     target: 'biao_gu',  type: 'parent_of' },
    { source: 'gusp',   target: 'biao_gu',  type: 'parent_of' },
    { source: 'jiu',    target: 'biao_jiu', type: 'parent_of' },
    { source: 'jiusp',  target: 'biao_jiu', type: 'parent_of' },

    // ===== spouse_of: 各辈夫妻（双向，存一次）=====
    { source: 'ggfa',  target: 'ggmo',  type: 'spouse_of' },
    { source: 'gfa',   target: 'gmo',   type: 'spouse_of' },
    { source: 'ffa',   target: 'fmo',   type: 'spouse_of' },
    { source: 'mggfa', target: 'mggmo', type: 'spouse_of' },
    { source: 'mgfa',  target: 'mgmo',  type: 'spouse_of' },
    { source: 'mfa',   target: 'mmo',   type: 'spouse_of' },
    { source: 'father', target: 'mother', type: 'spouse_of' },
    { source: 'bo',    target: 'bosp',  type: 'spouse_of' },
    { source: 'shu',   target: 'shusp', type: 'spouse_of' },
    { source: 'gu',    target: 'gusp',  type: 'spouse_of' },
    { source: 'jiu',   target: 'jiusp', type: 'spouse_of' },
    { source: 'yi',    target: 'yisp',  type: 'spouse_of' },
  ],
};
