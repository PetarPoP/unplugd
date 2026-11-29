// The race page's calls to the wiki race server functions (T47), with the phone's session.
import { clickWikiLink, getWikiArticle, getWikiRace, readyWikiRace, reportWikiHidden, type WikiRaceView } from '../../server/wiki/api'
import type { Article } from '../../server/wiki/wikipedia'
import { sessionToken } from '../session'

export type { Article, WikiRaceView }

const call = async <T>(fn: (input: { data: { session: string; duelId: string } }) => Promise<T>, duelId: string) =>
  fn({ data: { session: await sessionToken(), duelId } })

export const loadRace = (duelId: string) => call(getWikiRace, duelId)
export const sayReady = (duelId: string) => call(readyWikiRace, duelId)
export const loadCurrentArticle = (duelId: string) => call(getWikiArticle, duelId)
export const reportHidden = (duelId: string) => call(reportWikiHidden, duelId)

/** Follows a link on the server; rejects with an Error whose message is a race error code. */
export async function followLink(duelId: string, from: string, link: string): Promise<Article> {
  return clickWikiLink({ data: { session: await sessionToken(), duelId, from, link } })
}
