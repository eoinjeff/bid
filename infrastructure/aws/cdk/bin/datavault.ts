#!/usr/bin/env node
import { App } from 'aws-cdk-lib'
import { DataVaultStack } from '../lib/datavault-stack.js'

const app = new App()

new DataVaultStack(app, 'DataVaultStack', {
  internalJwtSecret: process.env.JWT_SECRET ?? (() => {
    throw new Error('JWT_SECRET must be set in the environment before running cdk synth/deploy')
  })(),
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
})
