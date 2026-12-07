"""Build an offline VSIX with the Python standard library."""

import json
from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile


EXTENSION = Path(__file__).resolve().parents[1]
ROOT = EXTENSION.parents[1]
manifest = json.loads((EXTENSION / 'package.json').read_text(encoding='utf-8'))
bundle = ROOT / 'packages/cli/dist/index.js'
if not bundle.is_file():
    raise SystemExit('场记 CLI 尚未构建。请先在仓库根目录运行 pnpm build。')

metadata = ET.Element('PackageManifest', Version='2.0.0', xmlns='http://schemas.microsoft.com/developer/vsx-schema/2011')
identity = ET.SubElement(metadata, 'Metadata')
ET.SubElement(identity, 'Identity', Id=manifest['name'], Version=manifest['version'], Publisher=manifest['publisher'], Language='zh-CN')
ET.SubElement(identity, 'DisplayName').text = manifest['displayName']
ET.SubElement(identity, 'Description').text = manifest['description']
ET.SubElement(identity, 'Categories').text = ','.join(manifest['categories'])
properties = ET.SubElement(identity, 'Properties')
ET.SubElement(properties, 'Property', Id='Microsoft.VisualStudio.Code.Engine', Value=manifest['engines']['vscode'])
ET.SubElement(ET.SubElement(metadata, 'Installation'), 'InstallationTarget', Id='Microsoft.VisualStudio.Code')
ET.SubElement(metadata, 'Dependencies')
assets = ET.SubElement(metadata, 'Assets')
for kind, path in [('Manifest', 'package.json'), ('Details', 'README.md'), ('License', 'LICENSE.txt')]:
    ET.SubElement(assets, 'Asset', Type=f'Microsoft.VisualStudio.Code.{kind}', Path=f'extension/{path}', Addressable='true')

types = ET.Element('Types', xmlns='http://schemas.openxmlformats.org/package/2006/content-types')
for suffix, mime in {
    'vsixmanifest': 'text/xml', 'json': 'application/json', 'cjs': 'application/javascript',
    'mjs': 'application/javascript', 'md': 'text/markdown', 'txt': 'text/plain',
}.items():
    ET.SubElement(types, 'Default', Extension=suffix, ContentType=mime)

dist = EXTENSION / 'dist'
dist.mkdir(exist_ok=True)
output = dist / f"{manifest['name']}-{manifest['version']}.vsix"
files = {
    'extension.vsixmanifest': ET.tostring(metadata, encoding='utf-8', xml_declaration=True),
    '[Content_Types].xml': ET.tostring(types, encoding='utf-8', xml_declaration=True),
    'extension/cli/index.mjs': bundle.read_bytes(),
    'extension/LICENSE.txt': (ROOT / 'LICENSE').read_bytes(),
    'extension/THIRD_PARTY_NOTICES.txt': (ROOT / 'packages/cli/THIRD_PARTY_NOTICES.txt').read_bytes(),
}
for name in ('README.md', 'package.json', 'extension.cjs', 'diagnostics.cjs', 'language-configuration.json', 'syntaxes/changji.tmLanguage.json'):
    files[f'extension/{name}'] = (EXTENSION / name).read_bytes()

staging = output.with_suffix('.tmp')
with ZipFile(staging, mode='w', compression=ZIP_DEFLATED) as archive:
    for name, data in sorted(files.items()):
        archive.writestr(name, data)
staging.replace(output)
print(output)
