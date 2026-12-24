// Pure catalog logic for scripts/generate-data.mjs: parsing project files, choosing the packages that belong in
// the catalog, and verifying them against nuget.org. Network access is injected so the logic is testable.

const SDK_PROJECT_PATH = /^packages\/[^/]+\/[^/]+\/src\/(?:[^/]+\/)?[^/]+\.csproj$/u

/** Whether a repository path is a candidate package project in the monorepo. */
export function isCandidateProject(path) {
  return SDK_PROJECT_PATH.test(path)
}

function tag(xml, name) {
  const match = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`, 'u'))
  return match ? match[1].trim() : undefined
}

/** Reads the package facts from a project file, or returns undefined when the project does not pack a package. */
export function parseProject(xml, path) {
  const id = tag(xml, 'PackageId')

  if (!id || tag(xml, 'IsPackable')?.toLowerCase() === 'false') {
    return undefined
  }

  return {
    id,
    description: tag(xml, 'Description'),
    type: tag(xml, 'PackageType') === 'MSBuildSdk' ? 'sdk' : undefined,
    path: path.replace(/\/[^/]+\.csproj$/u, '').replace(/\/src(\/[^/]+)?$/u, ''),
  }
}

export function inferCategory(packageId) {
  const parts = packageId.split('.')
  return parts.length >= 3 ? parts[1] : 'Tooling'
}

export function inferType(packageId) {
  return packageId.includes('.Templates.') ? 'template' : 'library'
}

/** The highest stable (non-prerelease) version in a NuGet flat-container index, or undefined. */
export function latestStable(versions) {
  const stable = versions
    .filter((version) => !version.includes('-'))
    .map((version) => ({ version, parts: version.split('.').map(Number) }))
    .sort((left, right) => {
      for (let index = 0; index < 4; index += 1) {
        const difference = (right.parts[index] ?? 0) - (left.parts[index] ?? 0)
        if (difference !== 0) {
          return difference
        }
      }
      return 0
    })

  return stable[0]?.version
}

/** Asks nuget.org which stable version of a package is published. Returns undefined when it is not (yet) published. */
export async function fetchPublishedVersion(id, fetchJson) {
  const index = await fetchJson(`https://api.nuget.org/v3-flatcontainer/${id.toLowerCase()}/index.json`)
  return index ? latestStable(index.versions ?? []) : undefined
}

/**
 * Builds the catalog entries. A package appears only when nuget.org lists a stable version of it, so the site never
 * claims a package that is not published. Packages that were found but not published are returned separately.
 */
export async function buildCatalog({ discovered, overrides, fetchJson }) {
  const packages = []
  const unpublished = []

  for (const found of discovered) {
    const version = await fetchPublishedVersion(found.id, fetchJson)

    if (!version) {
      unpublished.push(found.id)
      continue
    }

    const override = overrides.packages?.[found.id] ?? {}
    packages.push({
      id: found.id,
      repo: found.repo,
      path: found.path,
      category: override.category ?? inferCategory(found.id),
      type: override.type ?? found.type ?? inferType(found.id),
      description: override.description ?? found.description ?? `${found.id} package.`,
      version,
    })
  }

  packages.sort((left, right) => left.category.localeCompare(right.category) || left.id.localeCompare(right.id))
  const keys = [...new Set(packages.map((item) => item.category))].sort((left, right) => left.localeCompare(right))
  const categories = [{ key: 'all', label: 'All' }, ...keys.map((key) => ({ key, label: key }))]

  return { packages, categories, unpublished }
}
