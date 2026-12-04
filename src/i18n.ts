import type { Lang } from './store'

export const LINES: Record<Lang, string[]> = {
  ru: [
    'Привет.',
    'Здесь нет лишнего шума.',
    'Только идеи — и то, во что они превратились.',
    'Простые вещи. Без чужих глаз.',
    'Четыреста сорок восемь. Или просто — тринадцатый.',
    'Добро пожаловать.',
  ],
  en: [
    'Hello.',
    'No extra noise here.',
    'Just ideas — and what they became.',
    'Simple things. No prying eyes.',
    'Four-four-eight. Or simply — the thirteenth.',
    'Welcome.',
  ],
}

export const T = {
  ru: {
    start: 'начать',
    enter: 'на главную',
    loading: 'загрузка',
    language: 'язык',
    keysLang: 'язык',
    keysStart: 'начать',
    loadingModels: 'загрузка моделей',
    boot: ['запуск tty1', 'монтирование /проекты', 'звук: 3 трека, 6 реплик', 'шрифты и цвета'],
    menu: { projects: 'проекты', contacts: 'контакты', music: 'музыка', intro: 'интро', credits: 'титры' },
    selectHint: 'наведи на проект — модель покажется здесь. можно крутить мышкой.',
    tapHint: 'нажми на проект, чтобы увидеть модель',
    playing: 'играет',
    copy: 'скопировать ник',
    copied: 'скопировано',
    themeLabel: 'цвет экрана',
    themes: { amber: 'янтарь', green: 'зелёный', white: 'белый' },
    screen: 'экран',
    model3d: '3d',
    paused: 'пауза',
    soundHint: 'лучше со звуком',
    skip: 'пропустить',
    nick: 'тринадцатый',
    hello: 'Привет',
    welcome: 'Добро пожаловать',
    tagline: 'Тихие приложения для macOS. Открытый код, данные остаются у вас.',
    projects: 'Проекты',
    contacts: 'Где найти',
    replay: 'смотреть интро',
    open: 'открыть',
    source: 'Исходный код',
    credits: 'Благодарности',
    music: 'Музыка',
    nowPlaying: 'Сейчас играет',
    play: 'Играть',
    pause: 'Пауза',
    next: 'Следующий трек',
    prev: 'Предыдущий трек',
    mute: 'Выключить звук',
    unmute: 'Включить звук',
  },
  en: {
    start: 'start',
    enter: 'go to main',
    loading: 'loading',
    language: 'lang',
    keysLang: 'language',
    keysStart: 'start',
    loadingModels: 'loading models',
    boot: ['starting tty1', 'mounting /projects', 'audio: 3 tracks, 6 lines', 'fonts and colours'],
    menu: { projects: 'projects', contacts: 'contacts', music: 'music', intro: 'intro', credits: 'credits' },
    selectHint: 'hover a project to see its model here. drag to spin it.',
    tapHint: 'tap a project to see its model',
    playing: 'playing',
    copy: 'copy handle',
    copied: 'copied',
    themeLabel: 'screen colour',
    themes: { amber: 'amber', green: 'green', white: 'white' },
    screen: 'screen',
    model3d: '3d',
    paused: 'paused',
    soundHint: 'best with sound',
    skip: 'skip',
    nick: 'the thirteenth',
    hello: 'Hello',
    welcome: 'Welcome',
    tagline: 'Quiet apps for macOS. Open source, your data stays with you.',
    projects: 'Projects',
    contacts: 'Find me',
    replay: 'watch intro',
    open: 'open',
    source: 'Source code',
    credits: 'Credits',
    music: 'Music',
    nowPlaying: 'Now playing',
    play: 'Play',
    pause: 'Pause',
    next: 'Next track',
    prev: 'Previous track',
    mute: 'Mute',
    unmute: 'Unmute',
  },
} as const

export interface Project {
  name: string
  url: string
  /** which 3D object the background camera turns to */
  model: 'laptop' | 'keyboard' | 'phone'
  /** screenshot of the project, drawn in characters */
  shot: string
  platform: Record<Lang, string>
  text: Record<Lang, string>
  note: Record<Lang, string>
}

export const PROJECTS: Project[] = [
  {
    name: 'Quiet Note',
    url: 'https://aristocratonly.github.io/quiet-note/',
    model: 'laptop',
    shot: 'shots/quiet-note.jpg',
    platform: { ru: 'macOS · Windows и Linux в тестах', en: 'macOS · Windows and Linux in testing' },
    text: {
      ru: 'Заметки и OSINT-расследования в одном приложении. Код полностью открыт, все файлы хранятся у вас и больше ни у кого.',
      en: 'Notes and OSINT investigations in one app. Fully open source: every file stays on your machine and nowhere else.',
    },
    note: { ru: 'Слов не надо — проверяйте сами.', en: 'No need for words — see for yourself.' },
  },
  {
    name: 'Keytone',
    url: 'https://aristocratonly.github.io/keytone/',
    model: 'keyboard',
    shot: 'shots/keytone.jpg',
    platform: { ru: 'macOS', en: 'macOS' },
    text: {
      ru: 'Приятный звук механической клавиатуры и мыши для macOS. Без окон и настроек на полдня: иконка в строке меню, и всё.',
      en: 'The sound of a mechanical keyboard and mouse for macOS. No windows, no afternoon of settings: an icon in the menu bar, and that’s it.',
    },
    note: { ru: 'Ссылка на GitHub — на сайте проекта.', en: 'GitHub link is on the project page.' },
  },
  {
    name: 'status448',
    url: 'https://aristocratonly.github.io/',
    model: 'phone',
    shot: 'shots/status448.jpg',
    platform: { ru: 'Веб · GitHub Pages', en: 'Web · GitHub Pages' },
    text: {
      ru: 'Сайт-визитка, если его так можно назвать. Со статьями, которые я пишу сам.',
      en: 'A calling-card site, if you can call it that. With articles I write myself.',
    },
    note: { ru: 'Пока живёт на GitHub Pages.', en: 'Lives on GitHub Pages for now.' },
  },
]

/** url: null = no public profile link; clicking copies the handle instead */
export const SOCIALS: { name: string; handle: string; url: string | null }[] = [
  { name: 'Telegram', handle: '@outsidero', url: 'https://t.me/outsidero' },
  { name: 'GitHub', handle: 'aristocratonly', url: 'https://github.com/aristocratonly' },
  { name: 'Discord', handle: '@sl1nkix', url: null },
  { name: 'X', handle: '@predestinatos', url: 'https://x.com/predestinatos' },
]

export const CREDITS = [
  { what: 'mechanical keyboard with switches', who: 'joseph.timperley08', url: 'https://sketchfab.com/3d-models/mechanical-keyboard-with-switches-b7fd204286e940edbcee0ea9493e7496', license: 'CC BY 4.0' },
  { what: 'Security Camera (with Animations & Textures)', who: 'TampaJoey', url: 'https://sketchfab.com/3d-models/security-camera-with-animations-textures-631834aba23f43a482e4de7120d68d19', license: 'CC BY 4.0' },
  { what: 'MacBook Pro 14-inch M5', who: 'Apple User', url: 'https://sketchfab.com/3d-models/macbook-pro-14-inch-m5-652a992f4f244122ae251f9cbb81da1e', license: 'Sketchfab Standard' },
  { what: 'Apple iPhone 17 Pro Max', who: 'Apple User', url: 'https://sketchfab.com/3d-models/apple-iphone-17-pro-max-43570bd2d48f48b6aafb8adbb04e346d', license: 'Sketchfab Standard' },
]
