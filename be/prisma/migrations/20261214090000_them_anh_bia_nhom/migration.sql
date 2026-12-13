-- CreateTable
CREATE TABLE `group_covers` (
    `group_id` INTEGER NOT NULL,
    `data` MEDIUMBLOB NOT NULL,
    `mime_type` VARCHAR(30) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`group_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `group_covers` ADD CONSTRAINT `group_covers_group_id_fkey` FOREIGN KEY (`group_id`) REFERENCES `groups`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

