// Source dictionary. Every key added here must also be added to every other
// locale (TypeScript enforces this through the `Messages` type).

const en = {
  meta: {
    description: 'Stake it. Put the phone down. Go out with your crew.',
  },
  common: {
    back: 'Back',
    usdc: 'USDC',
    days: (n: number) => (n === 1 ? 'day' : 'days'),
    min: 'MIN',
    you: 'You',
  },
  nav: {
    label: 'Main navigation',
    home: 'Home',
    modes: 'Modes',
    pool: 'Pool',
    stats: 'Stats',
    newChallenge: 'New challenge',
    settings: 'Settings',
  },
  pills: {
    streak: (n: number) => `Streak: ${n} days`,
    balance: (amount: string) => `Stake: ${amount} USDC`,
  },
  start: {
    tagline: 'STAKE · PUT IT DOWN · GO OUT',
    intro: 'Set a daily limit and stake money. Go over it and the money goes into a pool for a night out with your crew.',
    steps: { stake: 'Stake', hold: 'Hold', goOut: 'Go out' },
    cta: 'Start',
  },
  home: {
    dayOf: (day: number, days: number) => `DAY ${day} / ${days}`,
    leftToday: 'LEFT TODAY',
    limitLeft: (pct: number) => `${pct} percent of the daily limit left`,
    history: (lost: number, won: number, day: number, left: number) =>
      `Challenge: ${lost} days lost, ${won} won, today is day ${day}, ${left} days to go`,
    teamToday: 'Crew today',
    daysLeft: (n: number) => `${n} DAYS LEFT`,
    leftTodayShort: 'left today',
    overLimit: 'over the limit',
    poolSavingFor: 'Pool is saving for',
    newChallenge: '+ New challenge',
  },
  newChallenge: {
    title: 'New SOT challenge',
    playMode: 'Play mode',
    solo: 'Solo',
    team: 'Crew',
    dailyLimit: 'DAILY LIMIT',
    hours: 'Hours',
    minutes: 'Minutes',
    stake: 'STAKE',
    duration: 'DURATION',
    goal: 'WHAT ARE YOU SAVING FOR?',
    goalPlaceholder: 'e.g. a weekend on Hvar',
    copy: 'Copy',
    copied: 'Copied',
    share: 'Share link',
    summary: (limit: string, perDay: string, goal: string) => ({
      before: 'Every day over ',
      limit,
      middle: ' you lose ',
      perDay: `${perDay} USDC`,
      after: goal ? ` and it goes to the pool for: ${goal}.` : '.',
    }),
    lock: (amount: string) => `Lock ${amount} USDC and start`,
    confirming: 'Confirm in your wallet…',
    failed: (reason: string) => `Could not start the challenge: ${reason}`,
  },
  pool: {
    players: (n: number) => `POOL · ${n} PLAYERS`,
    invite: 'Invite a friend',
    goalAria: 'Pool goal',
    savingFor: 'SAVING FOR',
    goalPlaceholder: 'Enter a goal, e.g. karting',
    target: 'goal',
    targetAria: 'Target amount in USDC',
    whoPaid: 'Who paid in',
    playersAria: 'Players in the pool',
    daysOver: (n: number) => `${n} ${n === 1 ? 'day' : 'days'} over`,
  },
  modes: {
    title: 'Game modes',
    subtitle: 'Pick how you want to challenge yourself.',
    active: 'ACTIVE',
    soon: 'COMING SOON',
    items: {
      sot: {
        name: 'SOT',
        description: 'A daily phone limit and a stake. Every day over the limit, part of the stake goes to the pool. Solo or with your crew.',
        play: 'Play SOT',
      },
      sotDuel: {
        name: 'SOT duel',
        description: 'Same limit for both, 1 on 1. The loser pays into the crew pool.',
        play: 'Challenge a friend',
      },
    },
  },
  stats: {
    title: 'Stats',
    subtitle: (mode: string, day: number, days: number) => `${mode} challenge · day ${day} of ${days}`,
    stakeAria: 'Stake',
    staked: 'Staked',
    toPool: 'Went to the pool',
    stillYours: 'Still yours',
    perDay: 'Per day',
    thisWeek: 'This week',
    limit: (h: number) => `limit ${h}h`,
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    summaryAria: 'Summary',
    avgPerDay: 'Average per day',
    daysWithin: 'Days within the limit',
    longestStreak: 'Longest streak',
  },
  duel: {
    /** `accusative` is used by languages with cases (Croatian: "Izazovi Marka") */
    title: (p: { name: string; accusative: string }) => `Challenge ${p.name}`,
    subtitle: 'Whoever loses pays into the crew pool.',
    gamemode: 'GAME MODE',
    sotDuel: 'SOT duel',
    sotDuelRules: 'Same limit for both, 1 on 1',
    send: (amount: string) => `Send challenge · ${amount} USDC`,
  },
  settings: {
    title: 'Settings',
    language: 'Language',
    theme: 'Theme',
    themes: { light: 'Light', dark: 'Dark', system: 'System' },
    wallet: 'Wallet',
    network: 'Network',
    about: 'About',
    version: 'Version',
    app: 'App',
  },
  wallet: {
    connect: 'Connect wallet',
    connectWith: (name: string) => `Connect ${name}`,
    connecting: 'Connecting…',
    connected: (address: string) => `Connected: ${address}`,
    notConnected: 'Not connected yet',
    disconnect: 'Disconnect',
    failed: 'Could not connect the wallet.',
    noWallet: 'No Solana wallet in this browser.',
    getPhantom: 'Get Phantom',
    openIn: (name: string) => `Open in ${name}`,
    openInHint: 'On a phone, open unplugd in your wallet app’s browser.',
    address: 'Address',
    sol: 'SOL',
    usdc: 'USDC',
    balanceFailed: 'Could not load the balance.',
    retry: 'Retry',
  },
  faucet: {
    title: 'Test funds (devnet)',
    intro: 'Devnet money is free and only for testing. Copy your address, paste it on the faucet, then refresh.',
    solNeeded: 'You need a little SOL to pay network fees. On the Solana faucet, pick Devnet.',
    getSol: 'Get test SOL',
    usdcNeeded: 'To stake you need test USDC. On the Circle faucet, pick Solana Devnet.',
    getUsdc: 'Get test USDC',
    copyAddress: 'Copy address',
    copied: 'Copied',
    copyManual: 'Select and copy your address:',
    refresh: 'Refresh',
  },
  install: {
    button: 'Install the app',
    installed: 'Installed on this device',
    ios: 'In Safari, tap Share, then Add to Home Screen.',
    manual: 'Open the browser menu and choose Install app or Add to Home screen.',
  },
  empty: {
    challenge: 'No challenge yet',
    challengeBody: 'Set a daily limit and a stake to start.',
    pool: 'No pool yet',
    poolBody: 'A pool starts with your first crew challenge.',
    start: 'Start a challenge',
  },
  loading: 'Loading…',
  notFound: {
    title: 'Page not found',
    body: 'This page does not exist, or it moved.',
    home: 'Back to home',
  },
  error: {
    title: 'Something went wrong',
    retry: 'Try again',
    notConnected: 'Not connected to the unplugd program yet',
    notConnectedBody: 'This screen reads your challenge from the unplugd program on devnet, and the app cannot reach it yet.',
  },
}

type Widen<T> = T extends (...args: infer A) => infer R
  ? (...args: A) => Widen<R>
  : T extends string
    ? string
    : T extends readonly (infer U)[]
      ? Widen<U>[]
      : { [K in keyof T]: Widen<T[K]> }

export type Messages = Widen<typeof en>

export default en satisfies Messages
