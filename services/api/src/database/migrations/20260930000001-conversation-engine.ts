import { DataTypes, Op, type QueryInterface } from 'sequelize';

const conversations = 'conversations';
const messages = 'messages';
const conversationIndex = 'conversations_user_status_updated_id_idx';
const idempotencyIndex = 'messages_conversation_request_role_unique';

export default {
  async up(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.addColumn(conversations, 'metadata', {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {}
    });
    await queryInterface.addColumn(messages, 'request_id', {
      type: DataTypes.STRING(128),
      allowNull: true
    });
    await queryInterface.addIndex(conversations, ['user_id', 'status', 'updated_at', 'id'], { name: conversationIndex });
    await queryInterface.addIndex(messages, ['conversation_id', 'request_id', 'role'], {
      name: idempotencyIndex,
      unique: true,
      where: { request_id: { [Op.ne]: null } }
    });
  },

  async down(queryInterface: QueryInterface): Promise<void> {
    await queryInterface.removeIndex(messages, idempotencyIndex);
    await queryInterface.removeIndex(conversations, conversationIndex);
    await queryInterface.removeColumn(messages, 'request_id');
    await queryInterface.removeColumn(conversations, 'metadata');
  }
};