//	A standard template for a basic monster
//	From the Elephant Mudlib
//	Use and experiment with this to get to understand how monsters work.
//	Designed by Larnen

#include "../include/include.h"

#include <std.h>

inherit MONSTER;

void create()
{
    ::create();
    set_name("guard");
    set_id(({"guard","dwarf guard"}));
    set_short("Dwarf Guard");
    set_long("This guard is a short fellow, sworn to defend the Wizard "
	     "whose workroom he guards. A Dwarf of few words, he "
	     "taciturnly stands watch, day and night.");
    set_level(10);
    set_gender("male");
    set_race("dwarf");
    set_class("fighter");

    set_spell_chance(20);
    set_spells(({"disarm","parry","whirl"}));

    set_emotes(1,({"Guard chuckles to himself.","Guard polishes his "
		   "sword","Guard salutes you."}),0);

    add_money("silver",10);
    add_object(OBDIR+"sword");
    command("wield sword in right hand");
}
