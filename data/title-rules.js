/**
 * 中国亲戚称谓查找表
 *
 * 输入：路径数组（来自 LLM 或关键词解析）
 *   path = [
 *     { from: 'self', rel: 'mother' },
 *     { from: 'mother', rel: 'father' },
 *     ...
 *   ]
 *
 * 输出：称谓字符串（如"外高祖父"），或 null（无法解析）
 *
 * 覆盖范围（v1）：
 *   ✓ 直系长辈（父母/祖父母/曾祖/高祖，含父系母系区分）
 *   ✓ 父母的兄弟姐妹（伯/叔/姑/舅/姨）
 *   ✓ 父母的兄弟姐妹的配偶（伯母/婶婶/姑父/舅妈/姨父）
 *   ✓ 自己的兄弟姐妹（哥/姐/弟/妹）
 *   ✗ 堂表兄弟姐妹、侄甥、孙辈（v2 再加）
 */

(function () {
  // ===== 辈分深度 → 前缀 =====
  const ANCESTOR_PREFIX = {
    1: '',         // 父亲/母亲
    2: '祖',       // 祖父/外祖父
    3: '曾祖',     // 曾祖父/外曾祖父
    4: '高祖',     // 高祖父/外高祖父
  };

  // ===== 性别 → 后缀 =====
  const GENDER_SUFFIX = {
    male: '父',
    female: '母',
  };

  // ===== 口语 vs 书面 =====
  const COLLOQUIAL = {
    // depth=2 的祖辈有特殊口语名
    '祖父': '爷爷',
    '祖母': '奶奶',
    '外祖父': '外公',
    '外祖母': '外婆',
    // 父母的兄弟姐妹也有口语
    '伯父': '伯伯',
    '叔父': '叔叔',
    '姑母': '姑姑',
    '舅父': '舅舅',
    '姨母': '姨妈',
  };

  // ===== 辅助：判断关系字符串 =====
  function relIs(rel, type) {
    if (rel === type) return true;
    if (rel.startsWith(type + '.')) return true;  // brother.older / sister.younger
    return false;
  }

  function relGender(rel) {
    if (rel === 'father' || relIs(rel, 'brother')) return 'male';
    if (rel === 'mother' || relIs(rel, 'sister')) return 'female';
    if (rel === 'son') return 'male';
    if (rel === 'daughter') return 'female';
    return null;
  }

  function relAge(rel) {
    if (rel.endsWith('.older')) return 'older';
    if (rel.endsWith('.younger')) return 'younger';
    return null;
  }

  // ===== 解析器 1：直系长辈（连续 father/mother 步骤）=====
  function resolveAncestor(path, targetGender) {
    // 必须全是 father/mother
    for (const step of path) {
      if (step.rel !== 'father' && step.rel !== 'mother') return null;
    }
    const depth = path.length;
    if (depth === 0 || depth > 4) return null;

    // depth=1：父母
    if (depth === 1) {
      return path[0].rel === 'father' ? '父亲' : '母亲';
    }

    // depth>=2：第一步行决定 父系/母系
    const firstStep = path[0].rel;  // 'father' or 'mother'
    const isMaternal = (firstStep === 'mother');
    const prefix = ANCESTOR_PREFIX[depth];
    const suffix = GENDER_SUFFIX[targetGender];
    if (!prefix || !suffix) return null;

    const formal = (isMaternal ? '外' : '') + prefix + suffix;
    return formal;
  }

  // ===== 解析器 2：父母的兄弟姐妹 =====
  // path[0] = father/mother（上行一步）
  // path[1] = brother.older / brother.younger / sister.older / sister.younger
  function resolveParentSibling(path, targetGender) {
    if (path.length !== 2) return null;
    const parentSide = path[0].rel;  // 'father' or 'mother'
    if (parentSide !== 'father' && parentSide !== 'mother') return null;
    const sibRel = path[1].rel;
    const sibGender = relGender(sibRel);
    if (!sibGender || !relAge(sibRel)) return null;

    if (parentSide === 'father') {
      if (sibGender === 'male') {
        return relAge(sibRel) === 'older' ? '伯父' : '叔父';
      }
      return '姑母';
    } else {  // mother
      if (sibGender === 'male') return '舅父';
      return '姨母';
    }
  }

  // ===== 解析器 3：父母的兄弟姐妹的配偶 =====
  // path[0] = father/mother
  // path[1] = brother/sister（任意年龄）
  // path[2] = spouse
  function resolveParentSiblingSpouse(path, targetGender) {
    if (path.length !== 3) return null;
    if (path[2].rel !== 'spouse') return null;
    const parentSide = path[0].rel;
    if (parentSide !== 'father' && parentSide !== 'mother') return null;
    const sibRel = path[1].rel;
    const sibGender = relGender(sibRel);
    if (!sibGender || !relAge(sibRel)) return null;

    // 配偶的称谓 = "X的配偶"——取决于原亲戚是伯/叔/姑/舅/姨
    if (parentSide === 'father') {
      if (sibGender === 'male') {
        return relAge(sibRel) === 'older' ? '伯母' : '婶婶';
      }
      return '姑父';
    } else {
      if (sibGender === 'male') return '舅妈';
      return '姨父';
    }
  }

  // ===== 解析器 4：自己的兄弟姐妹 =====
  // path[0] = brother.older / brother.younger / sister.older / sister.younger
  function resolveSibling(path, targetGender) {
    if (path.length !== 1) return null;
    const rel = path[0].rel;
    const gender = relGender(rel);
    const age = relAge(rel);
    if (!gender || !age) return null;
    if (gender === 'male') return age === 'older' ? '哥哥' : '弟弟';
    return age === 'older' ? '姐姐' : '妹妹';
  }

  // ===== 解析器 5：自己的兄弟姐妹的配偶（嫂子/弟妹/姐夫/妹夫）=====
  // path = [{brother/sister.*}, {spouse}]
  function resolveSiblingSpouse(path, targetGender) {
    if (path.length !== 2 || path[1].rel !== 'spouse') return null;
    const sibRel = path[0].rel;
    const gender = relGender(sibRel);
    const age = relAge(sibRel);
    if (!gender || !age) return null;
    if (gender === 'male') {
      return age === 'older' ? '嫂子' : '弟妹';
    }
    return age === 'older' ? '姐夫' : '妹夫';
  }

  // ===== 解析器 6：自己的兄弟姐妹的子女（侄子/侄女/外甥/外甥女）=====
  // path = [{brother/sister.*}, {son/daughter}]
  function resolveSiblingChild(path, targetGender) {
    if (path.length !== 2) return null;
    const sibRel = path[0].rel;
    const sibGender = relGender(sibRel);
    if (!sibGender) return null;
    const childRel = path[1].rel;
    if (childRel !== 'son' && childRel !== 'daughter') return null;
    const isMale = childRel === 'son';
    // 兄弟的孩子 = 侄子/侄女（父系，同姓）
    // 姐妹的孩子 = 外甥/外甥女（母系，异姓）
    if (sibGender === 'male') {
      return isMale ? '侄子' : '侄女';
    }
    return isMale ? '外甥' : '外甥女';
  }

  // ===== 解析器 7：父母的兄弟姐妹的子女（堂表兄弟姐妹）=====
  // path = [{father/mother}, {brother/sister.*}, {son/daughter}]
  function resolveCousin(path, targetGender) {
    if (path.length !== 3) return null;
    const parentSide = path[0].rel;
    if (parentSide !== 'father' && parentSide !== 'mother') return null;
    const sibRel = path[1].rel;
    const sibGender = relGender(sibRel);
    if (!sibGender || !relAge(sibRel)) return null;
    const childRel = path[2].rel;
    if (childRel !== 'son' && childRel !== 'daughter') return null;
    const isMale = childRel === 'son';

    // 父系兄弟的孩子（伯伯/叔叔的孩子）= 堂，同姓
    // 其他组合（父系姐妹 / 母系兄弟 / 母系姐妹 的孩子）= 表，异姓
    const isPaternal = (parentSide === 'father');
    const isFatherSideMale = (isPaternal && sibGender === 'male');
    const isTang = isFatherSideMale;  // 堂 = 父系兄弟的孩子

    // 长幼：缺少具体 birth_year 信息，规则默认按"older"
    // 真实场景应由前端基于 birth_year 推断，这里只返回固定称谓
    if (isTang) {
      return isMale ? '堂哥' : '堂姐';
    }
    return isMale ? '表哥' : '表姐';
  }

  // ===== 主入口：分类分发 =====
  window.resolveTitle = function (path, targetGender) {
    if (!path || path.length === 0) return null;

    // 按路径长度和首步类型分发
    // 1. 直系长辈：全 father/mother
    const allAncestor = path.every(s => s.rel === 'father' || s.rel === 'mother');
    if (allAncestor) {
      const t = resolveAncestor(path, targetGender);
      if (t) return t;
    }

    // 2. 单步兄弟姐妹
    if (path.length === 1) {
      const t = resolveSibling(path, targetGender);
      if (t) return t;
    }

    // 3. 父母 + 兄弟姐妹
    if (path.length === 2) {
      const t = resolveParentSibling(path, targetGender);
      if (t) return t;
    }

    // 4. 父母 + 兄弟姐妹 + 配偶
    if (path.length === 3 && path[2].rel === 'spouse') {
      const t = resolveParentSiblingSpouse(path, targetGender);
      if (t) return t;
    }

    // 5. 自己的兄弟姐妹的配偶
    if (path.length === 2 && path[1].rel === 'spouse') {
      const t = resolveSiblingSpouse(path, targetGender);
      if (t) return t;
    }

    // 6. 自己的兄弟姐妹的子女
    if (path.length === 2 && (path[1].rel === 'son' || path[1].rel === 'daughter')) {
      const t = resolveSiblingChild(path, targetGender);
      if (t) return t;
    }

    // 7. 父母的兄弟姐妹的子女（堂表）
    if (path.length === 3 && (path[2].rel === 'son' || path[2].rel === 'daughter')) {
      const t = resolveCousin(path, targetGender);
      if (t) return t;
    }

    return null;  // 无法解析
  };

  // ===== 辅助：返回口语版本（如"爷爷"代替"祖父"）=====
  window.colloquialTitle = function (formal) {
    if (!formal) return formal;
    return COLLOQUIAL[formal] || formal;
  };

  // ===== 自检：常见路径应能正确解析（开发用，演讲前可删）=====
  if (typeof window.__TITLE_RULES_DEBUG__ !== 'undefined') {
    const tests = [
      { path: [{ rel: 'father' }], gender: 'male', expect: '父亲' },
      { path: [{ rel: 'mother' }], gender: 'female', expect: '母亲' },
      { path: [{ rel: 'father' }, { rel: 'father' }], gender: 'male', expect: '祖父' },
      { path: [{ rel: 'father' }, { rel: 'mother' }], gender: 'female', expect: '祖母' },
      { path: [{ rel: 'mother' }, { rel: 'father' }], gender: 'male', expect: '外祖父' },
      { path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }], gender: 'male', expect: '外曾祖父' },
      { path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male', expect: '外高祖父' },
      { path: [{ rel: 'father' }, { rel: 'brother.older' }], gender: 'male', expect: '伯父' },
      { path: [{ rel: 'father' }, { rel: 'brother.younger' }], gender: 'male', expect: '叔父' },
      { path: [{ rel: 'father' }, { rel: 'sister.older' }], gender: 'female', expect: '姑母' },
      { path: [{ rel: 'mother' }, { rel: 'brother.older' }], gender: 'male', expect: '舅父' },
      { path: [{ rel: 'mother' }, { rel: 'sister.younger' }], gender: 'female', expect: '姨母' },
      { path: [{ rel: 'brother.older' }], gender: 'male', expect: '哥哥' },
      { path: [{ rel: 'sister.younger' }], gender: 'female', expect: '妹妹' },
      // 兄弟姐妹的配偶
      { path: [{ rel: 'brother.older' }, { rel: 'spouse' }], gender: 'female', expect: '嫂子' },
      { path: [{ rel: 'brother.younger' }, { rel: 'spouse' }], gender: 'female', expect: '弟妹' },
      { path: [{ rel: 'sister.older' }, { rel: 'spouse' }], gender: 'male', expect: '姐夫' },
      { path: [{ rel: 'sister.younger' }, { rel: 'spouse' }], gender: 'male', expect: '妹夫' },
      // 兄弟姐妹的子女
      { path: [{ rel: 'brother.older' }, { rel: 'son' }], gender: 'male', expect: '侄子' },
      { path: [{ rel: 'brother.older' }, { rel: 'daughter' }], gender: 'female', expect: '侄女' },
      { path: [{ rel: 'sister.older' }, { rel: 'son' }], gender: 'male', expect: '外甥' },
      { path: [{ rel: 'sister.older' }, { rel: 'daughter' }], gender: 'female', expect: '外甥女' },
      // 堂表
      { path: [{ rel: 'father' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male', expect: '堂哥' },
      { path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'son' }], gender: 'male', expect: '堂哥' },
      { path: [{ rel: 'father' }, { rel: 'sister.older' }, { rel: 'son' }], gender: 'male', expect: '表哥' },
      { path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male', expect: '表哥' },
      { path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'daughter' }], gender: 'female', expect: '表姐' },
    ];
    let pass = 0, fail = 0;
    for (const t of tests) {
      const got = window.resolveTitle(t.path, t.gender);
      if (got === t.expect) { pass++; }
      else { fail++; console.warn('[title-rules] FAIL', t.path, 'expected', t.expect, 'got', got); }
    }
    console.log('[title-rules] self-test:', pass, 'pass,', fail, 'fail');
  }
})();
