CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"seed" integer NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"score" integer
);
--> statement-breakpoint
CREATE INDEX "runs_player_idx" ON "runs" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "runs_score_idx" ON "runs" USING btree ("score" DESC NULLS LAST) WHERE "runs"."finished_at" is not null;