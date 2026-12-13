# -*- coding: utf-8 -*-
"""片假名歌名 -> 英文/罗马字检索别名（仅供搜索，不参与显示）。

原则：
  * 原始数据一个字不改；每首含片假名的歌在构建期派生 song.en 数组。
  * 通用罗马字兜底覆盖所有片假名歌；常见片假名单词表给出更自然的英文写法；
    data/song_en_aliases.json 收官方/公认的英文译名（如 Sugar Song and Bitter Step）。
  * 只做「能不能搜到」的宽松匹配，不保证译名唯一 —— 别名不出现在页面上。
"""
import json
import os
import re
import unicodedata

_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
_ALIAS_FILE = os.path.join(_ROOT, 'data', 'song_en_aliases.json')

# 假名片段（含片假名长音/促音）以及少量在歌名里充当连词的平假名。
_RUN_RE = re.compile(r'([\u30a0-\u30ff]+|と)')
_SEP = '・、，,/~〜～－—- \t'

_BASE = {
    'ア': 'a', 'イ': 'i', 'ウ': 'u', 'エ': 'e', 'オ': 'o',
    'カ': 'ka', 'キ': 'ki', 'ク': 'ku', 'ケ': 'ke', 'コ': 'ko',
    'サ': 'sa', 'シ': 'shi', 'ス': 'su', 'セ': 'se', 'ソ': 'so',
    'タ': 'ta', 'チ': 'chi', 'ツ': 'tsu', 'テ': 'te', 'ト': 'to',
    'ナ': 'na', 'ニ': 'ni', 'ヌ': 'nu', 'ネ': 'ne', 'ノ': 'no',
    'ハ': 'ha', 'ヒ': 'hi', 'フ': 'fu', 'ヘ': 'he', 'ホ': 'ho',
    'マ': 'ma', 'ミ': 'mi', 'ム': 'mu', 'メ': 'me', 'モ': 'mo',
    'ヤ': 'ya', 'ユ': 'yu', 'ヨ': 'yo',
    'ラ': 'ra', 'リ': 'ri', 'ル': 'ru', 'レ': 're', 'ロ': 'ro',
    'ワ': 'wa', 'ヲ': 'wo', 'ン': 'n',
    'ガ': 'ga', 'ギ': 'gi', 'グ': 'gu', 'ゲ': 'ge', 'ゴ': 'go',
    'ザ': 'za', 'ジ': 'ji', 'ズ': 'zu', 'ゼ': 'ze', 'ゾ': 'zo',
    'ダ': 'da', 'ヂ': 'ji', 'ヅ': 'zu', 'デ': 'de', 'ド': 'do',
    'バ': 'ba', 'ビ': 'bi', 'ブ': 'bu', 'ベ': 'be', 'ボ': 'bo',
    'パ': 'pa', 'ピ': 'pi', 'プ': 'pu', 'ペ': 'pe', 'ポ': 'po',
    'ヴ': 'vu',
    'ァ': 'a', 'ィ': 'i', 'ゥ': 'u', 'ェ': 'e', 'ォ': 'o',
    'ャ': 'ya', 'ュ': 'yu', 'ョ': 'yo',
    'と': 'to',
}

# 拗音 / 半浊音 / 外来音：先匹配三字，再匹配两字，最后单字。
_YOON = {
    'キャ': 'kya', 'キュ': 'kyu', 'キョ': 'kyo',
    'シャ': 'sha', 'シュ': 'shu', 'ショ': 'sho', 'シェ': 'she',
    'チャ': 'cha', 'チュ': 'chu', 'チョ': 'cho', 'チェ': 'che',
    'ジャ': 'ja', 'ジュ': 'ju', 'ジョ': 'jo', 'ジェ': 'je',
    'ニャ': 'nya', 'ニュ': 'nyu', 'ニョ': 'nyo',
    'ヒャ': 'hya', 'ヒュ': 'hyu', 'ヒョ': 'hyo',
    'ビャ': 'bya', 'ビュ': 'byu', 'ビョ': 'byo',
    'ピャ': 'pya', 'ピュ': 'pyu', 'ピョ': 'pyo',
    'ミャ': 'mya', 'ミュ': 'myu', 'ミョ': 'myo',
    'リャ': 'rya', 'リュ': 'ryu', 'リョ': 'ryo',
    'ギャ': 'gya', 'ギュ': 'gyu', 'ギョ': 'gyo',
    'ディ': 'di', 'ドゥ': 'du', 'デュ': 'dyu',
    'ファ': 'fa', 'フィ': 'fi', 'フェ': 'fe', 'フォ': 'fo',
    'ウィ': 'wi', 'ウェ': 'we', 'ウォ': 'wo',
    'クァ': 'kwa', 'クィ': 'kwi', 'クェ': 'kwe', 'クォ': 'kwo',
}

# 常见片假名单词 -> 英文写法。只用于检索别名，不展示给用户；
# 拿不准的词宁可不收，交回通用罗马字兜底。
_WORDS = {
    'シュガー': 'sugar', 'ソング': 'song', 'ビター': 'bitter', 'ステップ': 'step',
    'と': 'to', 'ドライ': 'dry', 'フラワー': 'flower', 'メルト': 'melt',
    'パレード': 'parade', 'バカンス': 'vacation', 'エイリアンズ': 'aliens',
    'エイリアン': 'alien', 'シリウス': 'sirius', 'ヒッチコック': 'hitchcock',
    'テーゼ': 'thesis', 'フォレスト': 'forest', 'ガーネット': 'garnet',
    'カルテ': 'chart', 'スイッチ': 'switch', 'パズル': 'puzzle',
    'プラネタリウム': 'planetarium', 'ラブ': 'love', 'ストーリー': 'story',
    'ディスコ': 'disco', 'エンヴィー': 'envy', 'エウテルペ': 'euterpe',
    'サザンカ': 'sasanqua', 'ワールド': 'world', 'ランプシェード': 'lampshade',
    'ビーナス': 'venus', 'フルーツ': 'fruits', 'バスケット': 'basket',
    'ピエロ': 'clown', 'アイロニ': 'irony', 'オレンジ': 'orange',
    'カタオモイ': 'kataomoi', 'コネクト': 'connect', 'ゴースト': 'ghost',
    'ルール': 'rule', 'スタッカート': 'staccato', 'ノーチラス': 'nautilus',
    'ハロ': 'hello', 'ハワユ': 'how are you', 'メランコリック': 'melancholic',
    'ライラック': 'lilac', 'ロキ': 'roki', 'ボーダーライン': 'borderline',
    'ミッドナイト': 'midnight', 'アイドル': 'idol', 'アンノウン': 'unknown',
    'マザーグース': 'mother goose', 'ギター': 'guitar', 'クリーム': 'cream',
    'ソーダ': 'soda', 'シャンデリア': 'chandelier', 'グレゴリオ': 'gregorio',
    'コールボーイ': 'callboy', 'サマータイム': 'summertime', 'レコード': 'record',
    'サムライ': 'samurai', 'ハート': 'heart', 'シルシ': 'shirushi',
    'スイート': 'sweet', 'マジック': 'magic', 'センチメンタル': 'sentimental',
    'センチメートル': 'centimeter', 'ダイアモンド': 'diamond', 'クレバス': 'crevasse',
    'トリノコ': 'torinoko', 'シティ': 'city', 'ドラえもん': 'doraemon',
    'ハイド': 'hide', 'アンド': 'and', 'シーク': 'seek', 'パンドラ': 'pandora',
    'コール': 'call', 'ピアノ': 'piano', 'レッスン': 'lesson', 'ファンサ': 'fansa',
    'フォニイ': 'phony', 'プライド': 'pride', 'ミカヅキ': 'mikazuki',
    'メリー': 'merry', 'ユラレル': 'yurarelu', 'ラブレター': 'love letter',
    'ラプンツェル': 'rapunzel', 'リモコン': 'remote', 'ロスト': 'lost',
    'ワン': 'one', 'ロミオ': 'romeo', 'シンデレラ': 'cinderella',
    'プラス': 'plus', 'リンゴ': 'apple', 'アクエリオン': 'aquarion',
    'フォーチュン': 'fortune', 'クッキー': 'cookie', 'サーキュレーション': 'circulation',
    'サマー': 'summer', 'セッション': 'session', 'デイズ': 'days',
    'ユートピア': 'utopia', 'エレジー': 'elegy', 'ルーレット': 'roulette',
    'ラプソディ': 'rhapsody', 'ドゥ': 'du', 'トロワ': 'trois',
    'ハッピー': 'happy', 'シンセサイザ': 'synthesizer', 'ドア': 'door',
    'ステイ': 'stay', 'ウィズ': 'with', 'ミー': 'me',
    'ドレミ': 'do re mi', 'ファロンド': 'fa rondo',
    'スパークル': 'sparkle', 'ワンダー': 'wonder', 'アスノ': 'asuno',
    'ヨゾラ': 'yozora', 'センチ': 'centi', 'モノ': 'mono',
}
_WORD_KEYS = sorted(_WORDS, key=len, reverse=True)


def _romaji(run, keep_long=False):
    """片假名片段 -> Hepburn 风格罗马字。keep_long 控制长音是否双写元音。"""
    s = unicodedata.normalize('NFKC', run)
    out = []
    double = False
    i = 0
    while i < len(s):
        ch = s[i]
        if ch in 'ー〜~':
            if keep_long and out and out[-1][-1:] in 'aeiou':
                out[-1] += out[-1][-1]
            i += 1
            continue
        if ch == 'ッ':
            double = True
            i += 1
            continue
        triple = s[i:i + 3]
        if triple in _YOON:
            r = _YOON[triple]
            i += 3
        else:
            pair = s[i:i + 2]
            if pair in _YOON:
                r = _YOON[pair]
                i += 2
            else:
                r = _BASE.get(ch, '')
                i += 1
        if double and r and r[0] not in 'aeiou':
            r = r[0] + r
        double = False
        if r:
            out.append(r)
    return ''.join(out)


def _english_run(run):
    """片假名片段 -> 单词表英文写法，未收的词退回罗马字。"""
    s = unicodedata.normalize('NFKC', run)
    words = []
    i = 0
    while i < len(s):
        hit = None
        for key in _WORD_KEYS:
            if s.startswith(key, i):
                hit = key
                break
        if hit:
            words.extend(w for w in _WORDS[hit].split(' ') if w)
            i += len(hit)
            continue
        if s[i] in _SEP:
            i += 1
            continue
        j = i + 1
        while j < len(s) and s[j] not in _SEP:
            if any(s.startswith(k, j) for k in _WORD_KEYS):
                break
            j += 1
        r = _romaji(s[i:j], keep_long=False)
        if r:
            words.append(r)
        i = j
    return ' '.join(w for w in words if w)


def _clean(s):
    """ASCII 片段归一化：只保留字母数字，避免标点干扰搜索。"""
    return ' '.join(w for w in re.findall(r'[A-Za-z0-9]+', s))


def _curated():
    try:
        with open(_ALIAS_FILE, encoding='utf-8') as f:
            doc = json.load(f)
    except (OSError, ValueError):
        return {}
    if not isinstance(doc, dict):
        return {}
    return {k: [str(x) for x in (v if isinstance(v, list) else [v])]
            for k, v in doc.items() if k and v}


def en_aliases(name):
    """歌名 -> 英文/罗马字检索别名数组；不含片假名则返回空数组。"""
    name = unicodedata.normalize('NFKC', name or '')
    parts = [p for p in _RUN_RE.split(name) if p]
    if not any(_RUN_RE.fullmatch(p) and p != 'と' for p in parts):
        return []

    pieces = []
    for p in parts:
        if p == 'と' or _RUN_RE.fullmatch(p):
            variants = [_english_run(p), _romaji(p), _romaji(p, keep_long=True)]
            pieces.append([v for v in dict.fromkeys(variants) if v])
        else:
            c = _clean(p)
            if c:
                pieces.append([c])

    out = []
    for v in _curated().get(name, []):
        c = _clean(v)
        if c and c.lower() not in [x.lower() for x in out]:
            out.append(c)

    # 逐段笛卡尔积（段数少，别名字数可控）；只保留听起来像英文/罗马字的完整串。
    combos = ['']
    for variants in pieces:
        combos = [a + ' ' + b if a else b for a in combos for b in variants]
        if len(combos) > 32:
            combos = combos[:32]
    for c in combos:
        c = c.strip()
        if c and c.lower() not in [x.lower() for x in out]:
            out.append(c)
        if len(out) >= 12:
            break
    return out
