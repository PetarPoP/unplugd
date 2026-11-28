// `pnpm codegen`: the committed Anchor IDL -> the Codama client in
// src/generated/ (AGENTS.md §6.2). Run it after the IDL changes and commit the
// result; never edit src/generated/ by hand.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rootNodeFromAnchor } from '@codama/nodes-from-anchor'
import { renderVisitor } from '@codama/renderers-js'
import { createFromRoot } from 'codama'

const idlUrl = new URL('../../../programs/unplugd/idl/unplugd.json', import.meta.url)
const webDir = fileURLToPath(new URL('..', import.meta.url))

const idl = JSON.parse(readFileSync(idlUrl, 'utf8'))
const codama = createFromRoot(rootNodeFromAnchor(idl))

await codama.accept(
  renderVisitor(webDir, {
    // Only @solana/kit is a dependency, so import everything from it.
    kitImportStrategy: 'rootOnly',
    // The web app's package.json is managed by hand.
    syncPackageJson: false,
  }),
)

console.log(`Generated the unplugd client from ${fileURLToPath(idlUrl)}`)
