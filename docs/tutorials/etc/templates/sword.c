//	A standard weapon
//	From the Elephant Mudlib
//	This should give you an idea of how to make a weapon. Armour and
//	even basic object are just as easy!

#include "../include/include.h"

#include <std.h>

inherit WEAPON;

void create()
{
    ::create();
    set_name("sword");
    set_id(({"sword","dwarf sword","Dwarf Sword"}));
    set_short("Dwarf Sword");
    set_long("The Dwarven guards sword is about 2 and a half foot long, "
	     "but has a very keen blade, and could easily sever somebody's "
	     "head. Assuming, of course, that the wielder could reach!");
    set_type("blade");
    set_level(10);
}
