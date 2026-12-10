-- AlterTable
ALTER TABLE `chat_conversations` ADD COLUMN `background` VARCHAR(20) NOT NULL DEFAULT 'default';

-- AlterTable
ALTER TABLE `chat_members` ADD COLUMN `cleared_up_to_message_id` INTEGER NULL;
