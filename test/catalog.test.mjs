import assert from 'node:assert/strict'
import test from 'node:test'

import { buildCatalog, fetchPublishedVersion, inferCategory, isCandidateProject, latestStable, parseProject } from '../scripts/catalog.mjs'

const project = (id, extra = '') => `<Project Sdk="Atya.Build.Sdk"><PropertyGroup><PackageId>${id}</PackageId><Description>About ${id}</Description>${extra}</PropertyGroup></Project>`

test('only package projects under packages/<family>/<name>/src are candidates', () => {
  assert.equal(isCandidateProject('packages/Diagnostics/Metrics/src/Metrics/Metrics.csproj'), true)
  assert.equal(isCandidateProject('packages/Build/Atya.Build.Sdk/src/Atya.Build.Sdk.csproj'), true)
  assert.equal(isCandidateProject('packages/Diagnostics/Metrics/tests/Metrics.UnitTests/Metrics.UnitTests.csproj'), false)
  assert.equal(isCandidateProject('reference/src/Atya.Reference.Api/Atya.Reference.Api.csproj'), false)
})

test('a project yields its id, description and folder; unpackable projects yield nothing', () => {
  const found = parseProject(project('Atya.Diagnostics.Metrics'), 'packages/Diagnostics/Metrics/src/Metrics/Metrics.csproj')

  assert.deepEqual(found, {
    id: 'Atya.Diagnostics.Metrics',
    description: 'About Atya.Diagnostics.Metrics',
    type: undefined,
    path: 'packages/Diagnostics/Metrics',
  })
  assert.equal(parseProject(project('Atya.X', '<IsPackable>false</IsPackable>'), 'packages/A/B/src/B.csproj'), undefined)
  assert.equal(parseProject('<Project><PropertyGroup/></Project>', 'packages/A/B/src/B.csproj'), undefined)
  assert.equal(parseProject(project('Atya.Build.Sdk', '<PackageType>MSBuildSdk</PackageType>'), 'packages/Build/Atya.Build.Sdk/src/Atya.Build.Sdk.csproj').type, 'sdk')
})

test('the latest stable version ignores prereleases and sorts numerically', () => {
  assert.equal(latestStable(['1.0.0', '1.10.0', '1.9.0', '2.0.0-alpha.1']), '1.10.0')
  assert.equal(latestStable(['0.1.0-preview.1']), undefined)
  assert.equal(latestStable([]), undefined)
})

test('categories come from the package id', () => {
  assert.equal(inferCategory('Atya.Diagnostics.Metrics'), 'Diagnostics')
  assert.equal(inferCategory('Atya.Foo'), 'Tooling')
})

test('a package is listed only when nuget.org has a stable version of it', async () => {
  const nuget = {
    'https://api.nuget.org/v3-flatcontainer/atya.published/index.json': { versions: ['1.0.0', '1.1.0'] },
    'https://api.nuget.org/v3-flatcontainer/atya.preview.only/index.json': { versions: ['0.1.0-preview.1'] },
  }
  const fetchJson = async (url) => nuget[url]

  const { packages, categories, unpublished } = await buildCatalog({
    discovered: [
      { id: 'Atya.Published', repo: 'Atya', path: 'packages/F/Published' },
      { id: 'Atya.Preview.Only', repo: 'Atya', path: 'packages/F/Preview.Only' },
      { id: 'Atya.Never.Pushed', repo: 'Atya', path: 'packages/F/Never.Pushed' },
    ],
    overrides: { packages: {} },
    fetchJson,
  })

  assert.deepEqual(packages.map((item) => [item.id, item.version]), [['Atya.Published', '1.1.0']])
  assert.deepEqual(unpublished, ['Atya.Preview.Only', 'Atya.Never.Pushed'])
  assert.deepEqual(categories, [{ key: 'all', label: 'All' }, { key: 'Tooling', label: 'Tooling' }])
})

test('overrides win over discovered descriptions and categories', async () => {
  const fetchJson = async () => ({ versions: ['1.0.0'] })

  const { packages } = await buildCatalog({
    discovered: [{ id: 'Atya.Diagnostics.Metrics', repo: 'Atya', path: 'p', description: 'from csproj' }],
    overrides: { packages: { 'Atya.Diagnostics.Metrics': { description: 'curated', category: 'Observability' } } },
    fetchJson,
  })

  assert.equal(packages[0].description, 'curated')
  assert.equal(packages[0].category, 'Observability')
})

test('a package missing from nuget.org yields no version', async () => {
  assert.equal(await fetchPublishedVersion('Atya.Missing', async () => undefined), undefined)
})
