// Sticker PDAs (T34), with the program address passed in, so the server and
// Node scripts (no Vite env) can use them too. Codama names the album seed
// after one instruction's field, so these are clearer.
import { getAddressEncoder, getProgramDerivedAddress, getU64Encoder, getUtf8Encoder, type Address } from '@solana/kit'

export async function findAlbumPda(programAddress: Address, user: Address): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [getUtf8Encoder().encode('album'), getAddressEncoder().encode(user)],
  })
  return pda
}

export async function findMatchPda(programAddress: Address, challenger: Address, matchId: bigint): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress,
    seeds: [getUtf8Encoder().encode('match'), getAddressEncoder().encode(challenger), getU64Encoder().encode(matchId)],
  })
  return pda
}
