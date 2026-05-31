import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { UserPlan, UserProfile } from './types';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const tableName = process.env.USERS_TABLE ?? '';

export async function getUserById(userId: string): Promise<UserProfile | null> {
  const result = await client.send(
    new GetCommand({
      TableName: tableName,
      Key: { userId },
    }),
  );
  return (result.Item as UserProfile | undefined) ?? null;
}

export async function getUserByEmail(email: string): Promise<UserProfile | null> {
  const result = await client.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: 'EmailIndex',
      KeyConditionExpression: 'email = :email',
      ExpressionAttributeValues: { ':email': email.toLowerCase() },
      Limit: 1,
    }),
  );
  return (result.Items?.[0] as UserProfile | undefined) ?? null;
}

export async function createUserProfile(params: {
  userId: string;
  email: string;
  name: string;
  plan?: UserPlan;
}): Promise<UserProfile> {
  const now = new Date().toISOString();
  const user: UserProfile = {
    userId: params.userId,
    email: params.email.toLowerCase(),
    name: params.name,
    plan: params.plan ?? 'free',
    createdAt: now,
    updatedAt: now,
  };

  await client.send(
    new PutCommand({
      TableName: tableName,
      Item: user,
      ConditionExpression: 'attribute_not_exists(userId)',
    }),
  );

  return user;
}

export async function upsertUserProfile(params: {
  userId: string;
  email: string;
  name: string;
  plan?: UserPlan;
}): Promise<UserProfile> {
  const existing = await getUserById(params.userId);
  if (existing) {
    const now = new Date().toISOString();
    await client.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { userId: params.userId },
        UpdateExpression: 'SET #name = :name, email = :email, updatedAt = :updatedAt',
        ExpressionAttributeNames: { '#name': 'name' },
        ExpressionAttributeValues: {
          ':name': params.name,
          ':email': params.email.toLowerCase(),
          ':updatedAt': now,
        },
      }),
    );
    return { ...existing, name: params.name, email: params.email.toLowerCase(), updatedAt: now };
  }
  return createUserProfile(params);
}
