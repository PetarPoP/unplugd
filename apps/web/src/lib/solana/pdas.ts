// Sticker PDAs (T34), without the wallet client, so server code can use them too.
// Codama names the album seed after one instruction's field, so these are clearer.
import { getAddressEncoder, getProgramDerivedAddress, getU64Encoder, getUtf8Encoder, type Address } from '@solana/kit'
import { PROGRAM_ADDRESS } from './config'

export async function findAlbumPda(user: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: PROGRAM_ADDRESS,
    seeds: [getUtf8Encoder().encode('album'), getAddressEncoder().encode(user)],
  })
  return pda
}

export async function findMatchPda(challenger: Address, matchId: bigint): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: PROGRAM_ADDRESS,
    seeds: [getUtf8Encoder().encode('match'), getAddressEncoder().encode(challenger), getU64Encoder().encode(matchId)],
  })
  return pda
}
