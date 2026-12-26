/* Catalog. Prices in shekels: printed copy PRICE, digital PDF copy PDF_PRICE. */
window.SHOP = {
  PRICE: 55,
  PDF_PRICE: 40,
  ONLINE_PAY: true,               // card or Bit on Morning's payment page for everyone (with ONLINE_PAY in functions/api/order.js)
  SHIPPING: 25,                   // postage for printed books by post, per order (pickup in Beer Yaakov is free)
  PHONE: '972547419393',
  PHONE_TXT: '054-741-93-93',
  AUTHOR_PHONE: '972547923229',   // messages for Yuri himself (he answers when he can; orders go to PHONE)
  AUTHOR_PHONE_TXT: '054-792-32-29',
  TURNSTILE_SITEKEY: '0x4AAAAAAFlRkbH4IslsdMUK'    // Cloudflare Turnstile site key (public): the bot check on the checkout
};

/* series: hebrew | detective | other. vol = number in the «Занимательный иврит» series.
   cover/spine: files in assets/covers (null = series-style CSS cover until the real one arrives).
   pages: number of excerpt pages in assets/pages/<id>-N.webp. pdf: a digital copy can be sold.
   left: printed copies left in stock. 1-5 shows «Последние экземпляры»; 0 = print sold out, only the digital copy
   (also add the id to PRINT_OUT in functions/api/order.js). Leave it out while stock is normal. */
window.BOOKS = [
  { id:'isr', series:'other', title:'Израиль для начинающих', sub:'Малоизвестный Израиль: имена, события, факты', cover:'isr', spine:'isr', pages:4, pdf:true, isNew:true, tone:'#2a3f7a',
    text:['Почему Голда Меир разрешила королю Иордании напасть на Израиль? Воевали ли в небе лётчики Израиля с лётчиками из СССР? Кого здесь называют левыми, а кого правыми? Служил ли Гречко в ЦАХАЛе? (Да, служил, и не один Гречко.)',
          'Имея эту книгу в кармане, вы в разговоре об Израиле легко заткнёте за пояс любого.'] },

  { id:'z1', series:'hebrew', vol:1, title:'Занимательный иврит', cover:'z1', spine:'z1', pages:4, pdf:true, tone:'#1f6fb0',
    text:['Книга, с которой началась серия. Написанная лёгким языком, она лишена назидательности учебника и в то же время служит справочником по многим вопросам языка.',
          'Пословицы, идиомы, поговорки: всё для того, чтобы изящно изъясняться на иврите. А тонкий, ненавязчивый юмор автора превращает чтение в удовольствие.'] },
  { id:'z2', series:'hebrew', vol:2, title:'Нюансы иврита', or:'Занимательный иврит 2', cover:'z2', spine:'z2', pages:4, pdf:true, tone:'#1f6fb0',
    text:['Вторая книга серии «Занимательный иврит». Весьма полезная и практичная: в ней много идиом, пословиц и распространённых сленговых выражений.','Написана в том же стиле, что и первая книга: лёгкий язык и мягкий, ненавязчивый юмор.'] },
  { id:'z3', series:'hebrew', vol:3, title:'Прогулки с ивритом', or:'Занимательный иврит 3', cover:'z3', spine:'z3', pages:4, pdf:true, tone:'#2b3f8f',
    text:['Как сказать на иврите «Сердце ёкнуло»? А как «Шмыгнул носом»? Казалось бы, простые выражения, но словари здесь не помогут.',
          'Книга выросла из рубрики «Прогулки с ивритом» в газете «Новости недели», которую читатели не могли отложить.'] },
  { id:'z4', series:'hebrew', vol:4, title:'Сленг, жаргон и прочие краски иврита', or:'Занимательный иврит 4', cover:'z4', spine:'z4', pages:4, pdf:true, tone:'#7a2f3b',
    text:['Израильский сленг со всеми его русскими, арабскими, английскими и прочими составляющими. Живой язык улицы, армии и рынка, которому не учат в ульпане.'] },
  { id:'z5', series:'hebrew', vol:5, title:'Иврит на пятёрку', or:'Занимательный иврит 5', cover:'z5', spine:'z5', pages:4, pdf:true, left:5, tone:'#1f6fb0',
    text:['Продолжает и дополняет серию бестселлеров. Лёгким пером, в свойственной ему манере тонкого юмора, автор раскрывает тайны древнего и такого молодого языка.',
          'И это не только об иврите: со страниц его «пятикнижия» встаёт образ сегодняшнего Израиля во всей его красе.'] },
  { id:'z6', series:'hebrew', vol:6, title:'Иврит в эфире', or:'Занимательный иврит 6', cover:'z6', spine:'z6', pages:4, pdf:true, tone:'#0d2a6b',
    text:['Написана по материалам еженедельной авторской рубрики на израильском радиоканале РЭКА, которая пользуется большим интересом у слушателей.',
          'Об этом древнем и молодом языке в занимательной и увлекательной форме: его загадки и его красота.'] },
  { id:'z7', series:'hebrew', vol:7, title:'Как на иврите взять быка за рога', or:'Занимательный иврит 7', cover:'z7', spine:'z7', pages:4, pdf:true, tone:'#2f62a8',
    text:['Эта книга опровергает известную мудрость, что пословицу на рынке не купишь: пословицу вполне можно купить, в книжном магазине.',
          'Есть ли в иврите аналог «В огороде бузина, а в Киеве дядька»? Как послать воздушный поцелуй? Можно ли коротко описать ностальгию по советскому пломбиру?'] },
  { id:'z8', series:'hebrew', vol:8, title:'Новые приключения иврита', or:'Занимательный иврит 8', cover:'z8', spine:'z8', pages:4, pdf:true, tone:'#5a3d86',
    text:['Восьмая книга об иврите и прямое продолжение прежних семи. Новые слова, новые истории и новые встречи с языком, который не перестаёт удивлять.'] },

  { id:'prig', series:'detective', title:'Приглашение к ограблению', sub:'Детективные повести', cover:'prig', spine:'prig', pages:4, pdf:true, tone:'#d4321f',
    text:['Убит депутат парламента. Одна из версий: его ликвидировали, потому что он имел компромат на сильных мира сего. А может, это месть за старые грехи?',
          'Два загадочных убийства, совершённые сходным способом, разделяют 15 лет. Что ещё объединяет их? В каждой повести загадка, которую герою, в полном соответствии с жанром, удаётся разгадать.'] },
  { id:'debut', series:'detective', title:'Дебют частного детектива', sub:'Детективные повести и рассказы', cover:'debut', spine:'debut', pages:4, pdf:true, tone:'#e2361f',
    text:['Хорошо, что дверь в офис частного детектива Макса Черняховского не из стекла, как ему давно советует секретарь Елена. Потому что клиентка, разъярённая смуглая молодая женщина, открыла её, пнув ногой.',
          '«Я тебе хорошо заплачу! Найди его, и я тебе заплачу!»'] },
  { id:'shp', series:'detective', title:'Шпионы попадаются на мелочах', sub:'Детективные повести', cover:'shp', spine:'shp', pages:4, pdf:true, tone:'#111214',
    text:['Любите традиционные детективы, в которых есть загадка и есть герой, который умеет её разгадать? Ищете книгу почитать в долгом полёте?',
          'Лёгкий язык, прозрачная интрига, неожиданный финал, галерея характеров, добрая улыбка: всё как в добротном детективе.'] },
  { id:'nhd', series:'detective', title:'Нет худа без добра', sub:'Рассказы', cover:'nhd', spine:'nhd', pages:4, pdf:true, tone:'#4b5a3a',
    text:['Сборник рассказов, который отличает тонкое письмо, изящный юмор, проникновение в психологию героев и живое воображение. Всё по-настоящему смешно, даже когда поучительно: о любви без грубости, об изнанке жизни без пошлости.',
          'О любви и о смешном, о вечном и злободневном, о жизни в далёких мирах и на соседней улице. Вас трогают истории о любви? Цените хорошую тонкую шутку? Любите поразмышлять над парадоксальным и непривычным? Эта книга для вас.'] },
  { id:'heb', series:'detective', title:'החקירה הראשונה של הבלש הפרטי', ru:'Первое расследование частного детектива', sub:'Книга на иврите', cover:'heb', spine:'heb', pages:4, pdf:true, rtl:true, tone:'#2b2d36',
    text:['Первая книга автора на иврите: сборник увлекательных детективных рассказов. В каждом загадка, которую главный герой по законам жанра неизменно разгадывает.',
          'Отличный повод читать на иврите с удовольствием, а не по обязанности.'] },
  { id:'razg', series:'other', title:'Разговорник русский-иврит', sub:'Иерусалим, 2024', cover:'razg', spine:'razg', pages:4, pdf:true, wide:true, tone:'#d0232a',
    text:['Карманный разговорник издательства Yuramedia: от «שלום» и «בוקר טוב» до первых настоящих разговоров. Для новых репатриантов, туристов и всех, кто начинает.'] }
];

/* page count of the print edition (from the print files) and the address of each book page: /<slug> */
var BOOK_EXTRA = { isr: [356, 'izrail-dlya-nachinayushchikh'], z1: [360, 'zanimatelnyj-ivrit-1'], z2: [360, 'zanimatelnyj-ivrit-2'], z3: [360, 'zanimatelnyj-ivrit-3'],
  z4: [360, 'zanimatelnyj-ivrit-4'], z5: [360, 'zanimatelnyj-ivrit-5'], z6: [360, 'zanimatelnyj-ivrit-6'], z7: [360, 'zanimatelnyj-ivrit-7'], z8: [357, 'zanimatelnyj-ivrit-8'],
  prig: [360, 'priglashenie-k-ogrableniyu'], debut: [360, 'debyut-chastnogo-detektiva'], shp: [360, 'shpiony-popadayutsya-na-melochakh'], nhd: [360, 'net-khuda-bez-dobra'],
  heb: [356, 'pervoe-rassledovanie-chastnogo-detektiva'], razg: [119, 'razgovornik-russkij-ivrit'] };
BOOKS.forEach(function (b) { var x = BOOK_EXTRA[b.id]; if (x) { b.np = x[0]; b.slug = x[1]; } });

/* address of each saved text (columns and posts): /<slug> */
window.TEXT_SLUG = { ponaslyshke: 'ivrit-ponaslyshke', glup: 'vse-ottenki-chelovecheskoj-gluposti', un: 'krazha-na-assamblee-oon', knesset: 'vinovnik-nobelevskoj-premii',
  eu: 'naiven-li-evropejskij-soyuz', buratino: 'odnokorennaya-organizatsiya', love: 'yazyk-kak-pervaya-lyubov', 'fb-dyuzhina': 'dyuzhina-vechor-i-trisar',
  'fb-nenavist': 'besplatnaya-nenavist', 'fb-likhora': 'likhora', 'fb-idish': 'idish-v-ivrite', 'fb-nit': 'krasnaya-nit-v-ivrite', 'fb-kolesnitsa': 'kolesnitsa-izrailya',
  'fb-kantselyarit': 'ot-odnoj-furazhnoj-korovy' };
window.bookHref = function (id) { var b = BOOKS.filter(function (x) { return x.id === id; })[0]; return b && b.slug ? b.slug : 'book.html?id=' + id; };
window.textHref = function (id) { return TEXT_SLUG[id] || 'article.html?id=' + id; };

/* «Слово под лупой»: word stories from the books (the lens on the home page and the articles page) */
window.WORDS = [
  { he: 'עץ או פלי?', tr: 'эц о пали', ru: 'Орёл или решка?', book: 'z1', src: 'Из книги «Занимательный иврит»',
    story: 'Когда решают подбросить монету, говорят: «Эц о пали?» В довоенной Палестине на одной стороне монеты было изображено дерево, «эц», а на другой по-английски написано «Палестайн». От него и взята часть: «пали».' },
  { he: 'מי שם ג׳וחא בסוכתי?', tr: 'ми сам Джоха бе-сукати', ru: 'Незваный гость', book: 'z5', src: 'Из книги «Иврит на пятёрку»',
    story: '«Кто поставил Джоху в моей сукке?» Так может процедить хозяин, заметив среди гостей нежелательную персону. Джоха: так на арабском величают знаменитого Ходжу Насреддина.' },
  { he: 'כל מילה בסלע', tr: 'коль мила бе-села', ru: 'Каждое слово на вес золота', book: 'z5', src: 'Из книги «Иврит на пятёрку»',
    story: 'Многие считают, что «села» здесь означает «скала», и понимают так: каждое слово выбито в камне. Но это ошибка. «Села» это название дорогой монеты.' },
  { he: 'מילה בסלע, משתוקא בתרין', tr: 'мила бе-села, маштока би-трен', ru: 'Речь серебро, молчанье золото', book: 'z5', src: 'Из книги «Иврит на пятёрку»',
    story: 'Арамейская пословица: «слово стоит одну селу, молчание две». «Трен» на арамейском значит «два», а в слове «маштока», молчание, легко узнать родственное ивритское «штика».' },
  { he: 'עם סגולה', tr: 'ам сгула', ru: 'Народ-сокровище', book: 'z6', src: 'Из книги «Иврит в эфире»',
    story: '«Сеголь» значит фиолетовый. Выходит, «сгула» фиолетовая? Не спешите вспоминать синих человечков из «Аватара». «Сгула» это сокровище, ценный клад. Переводчики ТАНАХа нашли изящный выход: «избранный народ».' },
  { he: 'עשרים דקות הייתם פה!', tr: 'эсрим дакот хайитем по', ru: '«Двадцать минут вы были здесь!»', book: 'z6', src: 'Из книги «Иврит в эфире»',
    story: 'Так говорит солдатам командир в израильской армии. Это явное влияние русского языка, где норма: «Чтобы через 20 минут вы были здесь!» Или коротко: «Встал! Пошёл!»' }
];
