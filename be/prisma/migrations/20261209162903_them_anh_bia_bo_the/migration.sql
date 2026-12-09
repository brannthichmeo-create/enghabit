-- CreateTable
CREATE TABLE `study_set_covers` (
    `topic_id` INTEGER NOT NULL,
    `data` MEDIUMBLOB NOT NULL,
    `mime_type` VARCHAR(30) NOT NULL,
    `updated_at` DATETIME(3) NOT NULL,

    PRIMARY KEY (`topic_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `study_set_covers` ADD CONSTRAINT `study_set_covers_topic_id_fkey` FOREIGN KEY (`topic_id`) REFERENCES `topics`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
