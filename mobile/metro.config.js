const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '..');

const config = getDefaultConfig(projectRoot);

// Monorepo: observar a raiz e resolver node_modules do app e da raiz (hoisting).
config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// Relatórios de cobertura (coverage/) são gerados pelos testes e não devem ser observados pelo Metro.
config.resolver.blockList = [
  ...[].concat(config.resolver.blockList ?? []),
  /[\\/]coverage[\\/]/,
];

config.resolver.alias = {
  '@ascendra/shared': path.resolve(monorepoRoot, 'shared/src'),
  '@/domain': path.resolve(monorepoRoot, 'shared/src/domain'),
  '@': path.resolve(projectRoot, 'src'),
};

module.exports = config;
