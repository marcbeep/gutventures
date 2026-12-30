ALTER TABLE "players" ALTER COLUMN "country" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "name_key" text;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_name_key_unique" UNIQUE("name_key");