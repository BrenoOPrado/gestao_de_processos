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

config.resolver.alias = {
  '@ascendra/shared': path.resolve(monorepoRoot, 'shared/src'),
  '@/domain': path.resolve(monorepoRoot, 'shared/src/domain'),
  '@': path.resolve(projectRoot, 'src'),
};

module.exports = config;
